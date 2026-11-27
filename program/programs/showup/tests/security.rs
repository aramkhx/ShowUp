mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use litesvm_token::spl_token;
use showup::{
    error::ShowUpError,
    state::{EventStatus, RegStatus},
};
use solana_keypair::Keypair;
use solana_signer::Signer;

/// Deterministic pseudo-random numbers (no extra dependencies).
struct Lcg(u64);
impl Lcg {
    fn next(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0 >> 33
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
}

/// Claims for `attendee` and returns how much their ATA received.
fn claim_amount(h: &mut H, cranker: &Keypair, event: &Pubkey, attendee: &Pubkey) -> u64 {
    let token = ata(attendee, &h.mint.clone());
    let before = if h.exists(&token) {
        h.balance(&token)
    } else {
        0
    };
    assert_ok(h.try_claim(cranker, event, attendee));
    h.balance(&token) - before
}

#[test]
fn prorata_is_sybil_neutral() {
    // One wallet locking 4X vs four wallets locking X each, with identical no-show pools.
    const X: u64 = 1_000_003; // odd, to force rounding
    let mut h = H::initialized();
    let (host, _) = h.user(0);

    // Event A: whale deposits 4X; two no-shows at 4X (pool 8X).
    let a = h.create_event(&host, 1, 4 * X, 100);
    let (whale, _) = h.attendee(&a);
    h.attendee(&a);
    h.attendee(&a);
    // Event B: four wallets at X; eight no-shows at X (pool 8X).
    let b = h.create_event(&host, 2, X, 100);
    let splits: Vec<Keypair> = (0..4).map(|_| h.attendee(&b).0).collect();
    for _ in 0..8 {
        h.attendee(&b);
    }

    h.warp_to_start(&a);
    assert_ok(h.try_check_in(&host, &a, &whale.pubkey()));
    for s in &splits {
        assert_ok(h.try_check_in(&host, &b, &s.pubkey()));
    }
    h.warp_past_close(&a);
    assert_ok(h.try_finalize(&a));
    assert_ok(h.try_finalize(&b));
    assert_eq!(h.event(&a).distributable, h.event(&b).distributable);

    let cranker = h.payer();
    let whale_total = claim_amount(&mut h, &cranker, &a, &whale.pubkey());
    let split_total: u64 = splits
        .iter()
        .map(|s| claim_amount(&mut h, &cranker, &b, &s.pubkey()))
        .sum();

    assert!(split_total <= whale_total, "splitting must not earn more");
    assert!(
        whale_total - split_total <= 4,
        "difference is rounding dust only: {whale_total} vs {split_total}"
    );
}

#[test]
fn every_attendee_gets_at_least_deposit_and_money_is_conserved() {
    let records = [(0, 0), (5, 0), (3, 0), (4, 1), (0, 2), (1, 3), (2, 0)];
    for seed in 1..=20u64 {
        let mut rng = Lcg(seed * 7919);
        let mut h = H::initialized();
        let (host, _) = h.user(0);
        let base = (1 + rng.below(10)) * USDC + rng.below(999_999);
        let event = h.create_event(&host, seed, base, 50);

        let n = 2 + rng.below(11) as usize;
        let mut people = Vec::new();
        for _ in 0..n {
            let (kp, token) = h.user(100 * USDC);
            let (att, ns) = records[rng.below(records.len() as u64) as usize];
            h.set_profile(&kp.pubkey(), att, ns);
            h.register(&kp, &token, &event);
            people.push(kp.pubkey());
        }

        h.warp_to_start(&event);
        for p in &people {
            if rng.below(3) > 0 {
                assert_ok(h.try_check_in(&host, &event, p));
            }
        }
        let deposits: Vec<(u64, RegStatus)> = people
            .iter()
            .map(|p| {
                let r = h.registration(&event, p);
                (r.deposit, r.status)
            })
            .collect();

        h.warp_past_close(&event);
        let t0 = h.balance(&h.treasury);
        assert_ok(h.try_finalize(&event));
        let e = h.event(&event);

        let cranker = h.payer();
        let mut paid = 0u64;
        for (p, (deposit, status)) in people.iter().zip(&deposits) {
            if e.attended_count == 0 {
                let got = claim_amount(&mut h, &cranker, &event, p);
                assert_eq!(got, *deposit, "seed {seed}: full refund when nobody came");
                paid += got;
            } else if *status == RegStatus::Attended {
                let got = claim_amount(&mut h, &cranker, &event, p);
                assert!(
                    got >= *deposit,
                    "seed {seed}: attendee got {got} < {deposit}"
                );
                paid += got;
            } else {
                assert_ok(h.try_mark_no_show(&cranker, &event, p));
            }
        }
        let dust = h.balance(&vault_pda(&event));
        assert!(
            dust <= e.attended_count as u64,
            "seed {seed}: dust {dust} too large"
        );
        assert_ok(h.try_close_event(&event));

        let treasury_gain = h.balance(&h.treasury) - t0;
        assert_eq!(treasury_gain, e.fee_taken + dust, "seed {seed}");
        assert_eq!(
            paid + treasury_gain,
            e.total_deposits,
            "seed {seed}: conservation"
        );
        if e.attended_count == 0 {
            assert_eq!(treasury_gain, 0, "seed {seed}: no fee when nobody came");
        }
        // Fee never exceeds 10% of forfeited deposits.
        let forfeited = e.total_deposits - e.attended_deposits;
        assert!(e.fee_taken * 10 <= forfeited, "seed {seed}");
    }
}

#[test]
fn vault_outflows_are_only_allowed_kinds() {
    let mut h = H::initialized();
    let (host, host_token) = h.user(0);
    let event = h.create_event(&host, 1, 3 * USDC, 20);
    let people: Vec<(Keypair, Pubkey)> = (0..6).map(|_| h.attendee(&event)).collect();
    let minted = 6 * 100 * USDC;
    let t0 = h.balance(&h.treasury);

    // One cancels in time (refund).
    let (c, ct) = (people[5].0.insecure_clone(), people[5].1);
    assert_ok(h.try_cancel_registration(&c, &event, &ct));
    // Three come, two don't.
    h.warp_to_start(&event);
    for (kp, _) in &people[0..3] {
        assert_ok(h.try_check_in(&host, &event, &kp.pubkey()));
    }
    h.warp_past_close(&event);
    assert_ok(h.try_finalize(&event));
    let fee = h.event(&event).fee_taken;
    let cranker = h.payer();
    for (kp, _) in &people[0..3] {
        assert_ok(h.try_claim(&cranker, &event, &kp.pubkey()));
    }
    for (kp, _) in &people[3..5] {
        assert_ok(h.try_mark_no_show(&cranker, &event, &kp.pubkey()));
    }
    let dust = h.balance(&vault_pda(&event));
    assert_ok(h.try_close_event(&event));

    let attendee_total: u64 = people.iter().map(|(_, t)| h.balance(t)).sum();
    let treasury_gain = h.balance(&h.treasury) - t0;
    assert_eq!(
        treasury_gain,
        fee + dust,
        "treasury gets only the fee and the dust"
    );
    assert_eq!(
        attendee_total + treasury_gain,
        minted,
        "nothing else left the vault"
    );
    assert_eq!(
        h.balance(&host_token),
        0,
        "the host never receives deposits"
    );
    assert!(!h.exists(&vault_pda(&event)));
    // Each attendee kept at least their own money.
    for (_, t) in &people[0..3] {
        assert!(h.balance(t) >= 100 * USDC);
    }
}

#[test]
fn admin_cannot_touch_vault() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 10);
    h.attendee(&event);
    let vault = vault_pda(&event);
    let admin = h.admin.insecure_clone();
    let admin_token = h.treasury; // admin-owned USDC account

    // Direct SPL transfer out of the vault signed by the admin.
    let ix = spl_token::instruction::transfer(
        &spl_token::ID,
        &vault,
        &admin_token,
        &admin.pubkey(),
        &[],
        5 * USDC,
    )
    .unwrap();
    assert!(h.send(&[ix], &[&admin]).is_err());

    // Closing the vault as the admin.
    let ix = spl_token::instruction::close_account(
        &spl_token::ID,
        &vault,
        &admin.pubkey(),
        &admin.pubkey(),
        &[],
    )
    .unwrap();
    assert!(h.send(&[ix], &[&admin]).is_err());

    // Host-only levers are closed to the admin too.
    assert_err(
        h.try_cancel_event(&admin, &event),
        ShowUpError::Unauthorized,
    );
    let ix = h.ix_set_scanner_key(&admin.pubkey(), &event, &admin.pubkey());
    assert_err(h.send(&[ix], &[&admin]), ShowUpError::Unauthorized);

    // Every admin instruction leaves the vault alone.
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(1000), Some(0), None);
    assert_ok(h.send(&[ix], &[&admin]));
    h.verify_host(&host.pubkey(), true);
    assert_eq!(h.balance(&vault), 5 * USDC);
}

#[test]
fn treasury_must_match_config_at_finalize() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 10);
    let (a, _) = h.attendee(&event);
    h.attendee(&event);
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
    h.warp_past_close(&event);

    // Someone tries to route the fee to their own USDC account.
    let (thief, thief_token) = h.user(0);
    let mut ix = h.ix_finalize(&event);
    ix.accounts[2].pubkey = thief_token;
    assert_err(h.send(&[ix], &[&thief]), ShowUpError::Unauthorized);
    assert_eq!(h.balance(&thief_token), 0);
}

#[test]
fn lower_fee_applies_and_zero_fee_pays_everything_out() {
    let mut h = H::initialized();
    let admin = h.admin.insecure_clone();
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(0), None, None);
    assert_ok(h.send(&[ix], &[&admin]));

    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 10);
    let (a, a_token) = h.attendee(&event);
    let (b, _) = h.attendee(&event);
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
    let t0 = h.balance(&h.treasury);
    h.settle_all(&event, &[a.pubkey(), b.pubkey()]);
    assert_eq!(h.balance(&h.treasury), t0);
    assert_eq!(h.balance(&a_token), 105 * USDC);
}

/// Every status gate rejects the wrong status, in both terminal states.
#[test]
fn status_matrix() {
    for status in [EventStatus::Finalized, EventStatus::Cancelled] {
        let mut h = H::initialized();
        let (host, _) = h.user(0);
        let mut args = h.default_args(5 * USDC, 10);
        args.scanner_key = host.pubkey();
        let event = h.create_event_with(&host, 1, args);
        let (a, a_token) = h.attendee(&event);
        let (b, _) = h.attendee(&event);

        if status == EventStatus::Cancelled {
            let start = h.event(&event).start_ts;
            h.warp_to(start - HOUR);
            assert_ok(h.try_cancel_event(&host, &event));
        } else {
            h.warp_to_start(&event);
            assert_ok(h.try_check_in(&host, &event, &b.pubkey()));
            h.warp_past_close(&event);
            assert_ok(h.try_finalize(&event));
        }
        assert_eq!(h.event(&event).status, status);
        let not_open = ShowUpError::EventNotOpen;

        let (c, c_token) = h.user(10 * USDC);
        assert_err(h.try_register(&c, &c_token, &event), not_open);
        assert_err(h.try_cancel_registration(&a, &event, &a_token), not_open);
        assert_err(h.try_check_in(&host, &event, &a.pubkey()), not_open);
        let reg = reg_pda(&event, &a.pubkey());
        let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &Keypair::new().pubkey());
        assert_err(h.send(&[ix], &[&a]), not_open);
        assert_err(h.try_cancel_event(&host, &event), not_open);
        let ix = h.ix_set_scanner_key(&host.pubkey(), &event, &Keypair::new().pubkey());
        assert_err(h.send(&[ix], &[&host]), not_open);
        assert_err(h.try_finalize(&event), not_open);
        if status == EventStatus::Cancelled {
            let cranker = h.payer();
            assert_err(
                h.try_mark_no_show(&cranker, &event, &a.pubkey()),
                ShowUpError::EventNotFinalized,
            );
        }
    }
}

#[test]
fn closed_event_accepts_nothing() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 10);
    let (a, _) = h.attendee(&event);
    assert_ok(h.try_cancel_event(&host, &event));
    h.settle_all(&event, &[a.pubkey()]);
    assert!(!h.exists(&event));

    let (c, c_token) = h.user(10 * USDC);
    assert!(h.try_register(&c, &c_token, &event).is_err());
    assert!(h.try_finalize(&event).is_err());
    assert!(h.try_close_event_raw(&event, &host.pubkey()).is_err());
}
