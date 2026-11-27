mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use showup::{
    error::ShowUpError,
    state::{EventStatus, UserProfile},
};
use solana_keypair::Keypair;
use solana_signer::Signer;

struct Party {
    h: H,
    host: Keypair,
    event: Pubkey,
    people: Vec<(Keypair, Pubkey)>,
}

/// Event (base `base`, capacity 100) with `n` New-band attendees holding 100 USDC each.
fn party(base: u64, n: usize) -> Party {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, base, 100);
    let people = (0..n).map(|_| h.attendee(&event)).collect();
    Party {
        h,
        host,
        event,
        people,
    }
}

impl Party {
    fn check_in(&mut self, idx: &[usize]) {
        self.h.warp_to_start(&self.event);
        for &i in idx {
            let a = self.people[i].0.pubkey();
            assert_ok(
                self.h
                    .try_check_in(&self.host.insecure_clone(), &self.event, &a),
            );
        }
    }
    fn key(&self, i: usize) -> Pubkey {
        self.people[i].0.pubkey()
    }
    fn all(&self) -> Vec<Pubkey> {
        self.people.iter().map(|(k, _)| k.pubkey()).collect()
    }
}

#[test]
fn example_10x5_7_attend() {
    let mut p = party(5 * USDC, 10);
    p.check_in(&[0, 1, 2, 3, 4, 5, 6]);
    p.h.warp_past_close(&p.event);
    let treasury = p.h.treasury;
    let t0 = p.h.balance(&treasury);

    assert_ok(p.h.try_finalize(&p.event));
    let e = p.h.event(&p.event);
    assert_eq!(e.status, EventStatus::Finalized);
    assert_eq!(e.fee_taken, 1_500_000); // 10% of 15 forfeited
    assert_eq!(e.distributable, 13_500_000);
    assert_eq!(p.h.balance(&treasury) - t0, 1_500_000);
    assert_eq!(p.h.balance(&vault_pda(&p.event)), 48_500_000);

    let cranker = p.h.payer();
    for i in 0..7 {
        let (a, token) = (p.key(i), p.people[i].1);
        let before = p.h.balance(&token);
        let lamports = p.h.lamports(&a);
        assert_ok(p.h.try_claim(&cranker, &p.event, &a));
        // 5 + 13.5 * 5 / 35 = 6.928571 USDC
        assert_eq!(p.h.balance(&token) - before, 6_928_571);
        // Registration rent goes back to the attendee.
        assert!(p.h.lamports(&a) > lamports);
        assert!(!p.h.exists(&reg_pda(&p.event, &a)));
    }
    for i in 7..10 {
        let before = p.h.lamports(&cranker.pubkey());
        assert_ok(p.h.try_mark_no_show(&cranker, &p.event, &p.key(i)));
        // Rent of a no-show's Registration goes to whoever resolves it.
        assert!(p.h.lamports(&cranker.pubkey()) > before);
        // No-shows lose their deposit.
        assert_eq!(p.h.balance(&p.people[i].1), 95 * USDC);
    }
    assert_eq!(p.h.event(&p.event).resolved_count, 10);

    // 48.5 - 7 * 6.928571 = 3 base units of rounding dust.
    assert_eq!(p.h.balance(&vault_pda(&p.event)), 3);
    let host_lamports = p.h.lamports(&p.host.pubkey());
    assert_ok(p.h.try_close_event(&p.event));
    assert_eq!(p.h.balance(&treasury) - t0, 1_500_003);
    assert!(!p.h.exists(&p.event));
    assert!(!p.h.exists(&vault_pda(&p.event)));
    assert!(
        p.h.lamports(&p.host.pubkey()) > host_lamports,
        "host gets the rent back"
    );
}

#[test]
fn nobody_attends_full_refund_no_fee() {
    let mut p = party(5 * USDC, 3);
    p.h.warp_past_close(&p.event);
    let t0 = p.h.balance(&p.h.treasury);
    assert_ok(p.h.try_finalize(&p.event));
    let e = p.h.event(&p.event);
    assert_eq!((e.fee_taken, e.distributable), (0, 0));
    assert_eq!(p.h.balance(&p.h.treasury), t0);

    let cranker = p.h.payer();
    assert_err(
        p.h.try_mark_no_show(&cranker, &p.event, &p.key(0)),
        ShowUpError::NoAttendees,
    );
    for i in 0..3 {
        assert_ok(p.h.try_claim(&cranker, &p.event, &p.key(i)));
        assert_eq!(p.h.balance(&p.people[i].1), 100 * USDC);
    }
    assert_ok(p.h.try_close_event(&p.event));
    assert_eq!(p.h.balance(&p.h.treasury), t0);
}

#[test]
fn cancelled_event_full_refund_no_fee_no_reputation() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    h.verify_host(&host.pubkey(), true);
    let event = h.create_event(&host, 1, 2 * USDC, 10);
    assert!(h.event(&event).reputation_eligible);
    let (a, a_token) = h.user(10 * USDC);
    h.set_profile(&a.pubkey(), 3, 0); // Reliable: locks 1.00
    h.register(&a, &a_token, &event);
    let (b, b_token) = h.attendee(&event);

    assert_ok(h.try_cancel_event(&host, &event));
    assert_eq!(h.event(&event).status, EventStatus::Cancelled);
    h.warp_past_close(&event);
    assert_err(h.try_finalize(&event), ShowUpError::EventNotOpen);

    let t0 = h.balance(&h.treasury);
    let cranker = h.payer();
    assert_err(
        h.try_mark_no_show(&cranker, &event, &a.pubkey()),
        ShowUpError::EventNotFinalized,
    );
    assert_ok(h.try_claim(&cranker, &event, &a.pubkey()));
    assert_ok(h.try_claim(&cranker, &event, &b.pubkey()));
    assert_eq!(h.balance(&a_token), 10 * USDC);
    assert_eq!(h.balance(&b_token), 100 * USDC);

    let pa: UserProfile = h.fetch(&profile_pda(&a.pubkey()));
    assert_eq!((pa.attended, pa.no_shows), (3, 0));
    let pb: UserProfile = h.fetch(&profile_pda(&b.pubkey()));
    assert_eq!((pb.attended, pb.no_shows), (0, 0));

    assert_ok(h.try_close_event(&event));
    assert_eq!(h.balance(&h.treasury), t0, "no fee, no dust");
}

#[test]
fn cancelled_after_checkins_still_refunds() {
    let mut p = party(5 * USDC, 2);
    let start = p.h.event(&p.event).start_ts;
    p.h.warp_to(start - HOUR);
    let host = p.host.insecure_clone();
    assert_ok(p.h.try_check_in(&host, &p.event, &p.key(0)));
    assert_ok(p.h.try_cancel_event(&host, &p.event));
    let cranker = p.h.payer();
    for i in 0..2 {
        assert_ok(p.h.try_claim(&cranker, &p.event, &p.key(i)));
        assert_eq!(p.h.balance(&p.people[i].1), 100 * USDC);
    }
    assert_ok(p.h.try_close_event(&p.event));
}

#[test]
fn cancel_registration_refunds_and_frees_spot() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 1);
    let (a, a_token) = h.attendee(&event);
    let (b, b_token) = h.user(10 * USDC);
    assert_err(h.try_register(&b, &b_token, &event), ShowUpError::EventFull);

    let lamports = h.lamports(&a.pubkey());
    assert_ok(h.try_cancel_registration(&a, &event, &a_token));
    assert_eq!(h.balance(&a_token), 100 * USDC);
    assert!(
        h.lamports(&a.pubkey()) > lamports,
        "rent back to the attendee"
    );
    assert!(!h.exists(&reg_pda(&event, &a.pubkey())));
    let e = h.event(&event);
    assert_eq!((e.registered_count, e.total_deposits), (0, 0));
    assert_eq!(h.balance(&vault_pda(&event)), 0);

    // The spot opened up.
    assert_ok(h.try_register(&b, &b_token, &event));
    // Cancelling in time doesn't touch the band.
    let p: UserProfile = h.fetch(&profile_pda(&a.pubkey()));
    assert_eq!((p.attended, p.no_shows), (0, 0));
}

#[test]
fn cancel_registration_after_deadline_fails() {
    let mut p = party(5 * USDC, 2);
    let deadline = p.h.event(&p.event).cancel_deadline;
    let (a0, t0) = (p.people[0].0.insecure_clone(), p.people[0].1);
    let (a1, t1) = (p.people[1].0.insecure_clone(), p.people[1].1);
    p.h.warp_to(deadline - 1);
    assert_ok(p.h.try_cancel_registration(&a0, &p.event, &t0));
    p.h.warp_to(deadline);
    assert_err(
        p.h.try_cancel_registration(&a1, &p.event, &t1),
        ShowUpError::CancelDeadlinePassed,
    );
}

#[test]
fn cancel_registration_when_attended_fails() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let mut args = h.default_args(USDC, 10);
    args.cancel_deadline = args.start_ts; // free cancellation right up to the start
    let event = h.create_event_with(&host, 1, args);
    let (a, a_token) = h.attendee(&event);
    let start = h.event(&event).start_ts;
    h.warp_to(start - HOUR);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
    assert_err(
        h.try_cancel_registration(&a, &event, &a_token),
        ShowUpError::NotRegistered,
    );
}

#[test]
fn cancel_registration_by_someone_else_fails() {
    let mut p = party(5 * USDC, 1);
    let (thief, thief_token) = p.h.user(0);
    let mut ix =
        p.h.ix_cancel_registration(&thief.pubkey(), &p.event, &thief_token);
    // Point at the victim's Registration.
    ix.accounts[5].pubkey = reg_pda(&p.event, &p.key(0));
    assert_err(p.h.send(&[ix], &[&thief]), ShowUpError::Unauthorized);
    assert_eq!(p.h.balance(&thief_token), 0);
}

#[test]
fn finalize_before_close_fails() {
    let mut p = party(5 * USDC, 1);
    let close = p.h.event(&p.event).checkin_close_ts;
    p.h.warp_to(close);
    assert_err(p.h.try_finalize(&p.event), ShowUpError::CheckInStillOpen);
    p.h.warp_to(close + 1);
    assert_ok(p.h.try_finalize(&p.event));
}

#[test]
fn finalize_twice_fails() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let t = p.h.balance(&p.h.treasury);
    assert_err(p.h.try_finalize(&p.event), ShowUpError::EventNotOpen);
    assert_eq!(p.h.balance(&p.h.treasury), t, "fee taken once");
}

#[test]
fn claim_and_mark_before_finalize_fail() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    let cranker = p.h.payer();
    assert_err(
        p.h.try_claim(&cranker, &p.event, &p.key(0)),
        ShowUpError::EventNotFinalized,
    );
    assert_err(
        p.h.try_mark_no_show(&cranker, &p.event, &p.key(1)),
        ShowUpError::EventNotFinalized,
    );
}

#[test]
fn claim_by_third_party_pays_attendee_ata() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let (stranger, stranger_token) = p.h.user(0);
    assert_ok(p.h.try_claim(&stranger, &p.event, &p.key(0)));
    // 5 + 4.5 (5 forfeited minus 10% fee)
    assert_eq!(p.h.balance(&p.people[0].1), 95 * USDC + 9_500_000);
    assert_eq!(p.h.balance(&stranger_token), 0);
}

#[test]
fn claim_with_wrong_attendee_account_fails() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let (thief, _) = p.h.user(0);
    let mut ix = p.h.ix_claim(&thief.pubkey(), &p.event, &thief.pubkey());
    // Victim's Registration, thief as the "attendee" and thief's ATA as destination.
    ix.accounts[6].pubkey = reg_pda(&p.event, &p.key(0));
    ix.accounts[7].pubkey = profile_pda(&p.key(0));
    assert_err(p.h.send(&[ix], &[&thief]), ShowUpError::Unauthorized);
}

#[test]
fn claim_creates_missing_ata() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let (other, _) = h.user(0);
    let event = h.create_event(&host, 1, 5 * USDC, 10);
    h.attendee(&event); // a no-show, so there's a bonus
    let (a, a_token) = h.user(5 * USDC);
    h.register(&a, &a_token, &event);
    assert_eq!(h.balance(&a_token), 0);
    // The attendee closes their now-empty USDC account.
    let admin = h.admin.insecure_clone();
    litesvm_token::CloseAccount::new(&mut h.svm, &admin, &a_token, &a.pubkey())
        .owner(&a)
        .send()
        .unwrap();
    assert!(!h.exists(&a_token));

    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
    h.warp_past_close(&event);
    assert_ok(h.try_finalize(&event));
    assert_ok(h.try_claim(&other, &event, &a.pubkey()));
    assert_eq!(h.balance(&ata(&a.pubkey(), &h.mint.clone())), 9_500_000);
}

#[test]
fn claim_no_show_fails_when_someone_attended() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let cranker = p.h.payer();
    assert_err(
        p.h.try_claim(&cranker, &p.event, &p.key(1)),
        ShowUpError::IsNoShow,
    );
}

#[test]
fn mark_no_show_on_attendee_fails() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let cranker = p.h.payer();
    assert_err(
        p.h.try_mark_no_show(&cranker, &p.event, &p.key(0)),
        ShowUpError::AlreadyAttended,
    );
}

#[test]
fn double_claim_fails() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let cranker = p.h.payer();
    assert_ok(p.h.try_claim(&cranker, &p.event, &p.key(0)));
    let balance = p.h.balance(&p.people[0].1);
    assert!(p.h.try_claim(&cranker, &p.event, &p.key(0)).is_err());
    assert_eq!(p.h.balance(&p.people[0].1), balance);
    assert_eq!(p.h.event(&p.event).resolved_count, 1);
}

#[test]
fn claim_after_mark_no_show_fails() {
    let mut p = party(5 * USDC, 2);
    p.check_in(&[0]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    let cranker = p.h.payer();
    assert_ok(p.h.try_mark_no_show(&cranker, &p.event, &p.key(1)));
    assert!(p.h.try_claim(&cranker, &p.event, &p.key(1)).is_err());
    assert!(p.h.try_mark_no_show(&cranker, &p.event, &p.key(1)).is_err());
    assert_eq!(p.h.balance(&p.people[1].1), 95 * USDC);
    assert_eq!(p.h.event(&p.event).resolved_count, 1);
}

#[test]
fn reputation_updates_only_when_eligible() {
    for eligible in [true, false] {
        let mut h = H::initialized();
        let (host, _) = h.user(0);
        if eligible {
            h.verify_host(&host.pubkey(), true);
        }
        let event = h.create_event(&host, 1, 2 * USDC, 10);
        assert_eq!(h.event(&event).reputation_eligible, eligible);
        let (came, _) = h.attendee(&event);
        let (stayed_home, _) = h.attendee(&event);
        h.warp_to_start(&event);
        assert_ok(h.try_check_in(&host, &event, &came.pubkey()));
        h.settle_all(&event, &[came.pubkey(), stayed_home.pubkey()]);

        let pc: UserProfile = h.fetch(&profile_pda(&came.pubkey()));
        let pn: UserProfile = h.fetch(&profile_pda(&stayed_home.pubkey()));
        let n = u32::from(eligible);
        assert_eq!((pc.attended, pc.no_shows), (n, 0), "eligible={eligible}");
        assert_eq!((pn.attended, pn.no_shows), (0, n), "eligible={eligible}");
    }
}

#[test]
fn cancel_event_after_start_fails() {
    let mut p = party(5 * USDC, 1);
    let host = p.host.insecure_clone();
    p.h.warp_to_start(&p.event);
    assert_err(
        p.h.try_cancel_event(&host, &p.event),
        ShowUpError::EventStarted,
    );
}

#[test]
fn cancel_event_host_only() {
    let mut p = party(5 * USDC, 1);
    let (stranger, _) = p.h.user(0);
    assert_err(
        p.h.try_cancel_event(&stranger, &p.event),
        ShowUpError::Unauthorized,
    );
    let admin = p.h.admin.insecure_clone();
    assert_err(
        p.h.try_cancel_event(&admin, &p.event),
        ShowUpError::Unauthorized,
    );
}

#[test]
fn close_event_fails_while_unresolved_then_succeeds() {
    let mut p = party(5 * USDC, 3);
    assert_err(
        p.h.try_close_event(&p.event),
        ShowUpError::EventNotFinalized,
    );
    p.check_in(&[0, 1]);
    p.h.warp_past_close(&p.event);
    assert_ok(p.h.try_finalize(&p.event));
    assert_err(p.h.try_close_event(&p.event), ShowUpError::Unresolved);

    let cranker = p.h.payer();
    assert_ok(p.h.try_claim(&cranker, &p.event, &p.key(0)));
    assert_ok(p.h.try_claim(&cranker, &p.event, &p.key(1)));
    assert_err(p.h.try_close_event(&p.event), ShowUpError::Unresolved);
    assert_ok(p.h.try_mark_no_show(&cranker, &p.event, &p.key(2)));
    assert_ok(p.h.try_close_event(&p.event));
    assert!(!p.h.exists(&p.event));
}

#[test]
fn close_event_rent_goes_to_host() {
    let mut p = party(5 * USDC, 0);
    let host = p.host.insecure_clone();
    let rent = p.h.lamports(&p.event) + p.h.lamports(&vault_pda(&p.event));
    assert_ok(p.h.try_cancel_event(&host, &p.event));
    let before = p.h.lamports(&host.pubkey());
    assert_ok(p.h.try_close_event(&p.event));
    assert_eq!(p.h.lamports(&host.pubkey()) - before, rent);
    let _ = p.all();
}

#[test]
fn fee_change_after_creation_does_not_apply() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let before = h.create_event(&host, 1, 5 * USDC, 10);
    // Admin drops the fee to 0 after `before` exists, then a second event is made.
    let admin = h.admin.insecure_clone();
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(0), None, None);
    assert_ok(h.send(&[ix], &[&admin]));
    let after = h.create_event(&host, 2, 5 * USDC, 10);
    assert_eq!(h.event(&before).fee_bps, 1000);
    assert_eq!(h.event(&after).fee_bps, 0);

    // Same shape in both: one comes, one doesn't (5 USDC forfeited).
    let mut people = Vec::new();
    for event in [before, after] {
        let (came, _) = h.attendee(&event);
        let (no_show, _) = h.attendee(&event);
        people.push((event, came, no_show));
    }
    h.warp_to_start(&before);
    for (event, came, _) in &people {
        assert_ok(h.try_check_in(&host, event, &came.pubkey()));
    }
    h.warp_past_close(&before);
    assert_ok(h.try_finalize(&before));
    assert_ok(h.try_finalize(&after));
    assert_eq!(h.event(&before).fee_taken, 500_000, "10% fixed at creation");
    assert_eq!(h.event(&after).fee_taken, 0);

    // The reverse: raising the fee later doesn't raise it for an existing event either.
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(1000), None, None);
    assert_ok(h.send(&[ix], &[&admin]));
    assert_eq!(h.event(&after).fee_bps, 0);
    for (event, came, no_show) in &people {
        h.settle_all(event, &[came.pubkey(), no_show.pubkey()]);
    }
}
