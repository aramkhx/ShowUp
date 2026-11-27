mod common;

use common::*;
use showup::{
    error::ShowUpError,
    state::{EventStatus, HostProfile},
};
use solana_keypair::Keypair;
use solana_signer::Signer;

#[test]
fn creates_event_vault_and_host_profile() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let scanner = Keypair::new().pubkey();
    let mut args = h.default_args(5 * USDC, 60);
    args.scanner_key = scanner;
    let event = h.create_event_with(&host, 7, args.clone());

    let e = h.event(&event);
    assert_eq!(e.host, host.pubkey());
    assert_eq!(e.event_id, 7);
    assert_eq!(e.scanner_key, scanner);
    assert_eq!(e.mint, h.mint);
    assert_eq!(e.base_deposit, 5 * USDC);
    assert_eq!(e.capacity, 60);
    assert_eq!(e.start_ts, args.start_ts);
    assert_eq!(e.cancel_deadline, args.cancel_deadline);
    assert_eq!(e.checkin_close_ts, args.checkin_close_ts);
    assert_eq!(e.status, EventStatus::Open);
    assert_eq!(
        (
            e.registered_count,
            e.total_deposits,
            e.attended_count,
            e.attended_deposits
        ),
        (0, 0, 0, 0)
    );
    assert!(!e.reputation_eligible, "unverified host");
    assert_eq!(e.fee_bps, DEFAULT_FEE_BPS, "fee snapshotted from config");

    // Vault: token account for the mint, owned by the Event PDA, empty.
    let vault = vault_pda(&event);
    assert_eq!(h.balance(&vault), 0);
    let acc =
        litesvm_token::get_spl_account::<litesvm_token::spl_token::state::Account>(&h.svm, &vault)
            .unwrap();
    assert_eq!(acc.owner, event);
    assert_eq!(acc.mint, h.mint);

    let hp: HostProfile = h.fetch(&host_pda(&host.pubkey()));
    assert_eq!(hp.host, host.pubkey());
    assert!(!hp.verified);
}

#[test]
fn same_event_id_twice_fails() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    h.create_event(&host, 1, 5 * USDC, 10);
    let args = h.default_args(5 * USDC, 10);
    let mint = h.mint;
    let ix = h.ix_create_event(&host.pubkey(), 1, &mint, args);
    assert!(h.send(&[ix], &[&host]).is_err());
}

#[test]
fn rejects_wrong_mint() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let other = h.other_mint();
    let args = h.default_args(5 * USDC, 10);
    let ix = h.ix_create_event(&host.pubkey(), 1, &other, args);
    assert_err(h.send(&[ix], &[&host]), ShowUpError::WrongMint);
}

#[test]
fn rejects_zero_deposit() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let args = h.default_args(0, 10);
    let mint = h.mint;
    let ix = h.ix_create_event(&host.pubkey(), 1, &mint, args);
    assert_err(h.send(&[ix], &[&host]), ShowUpError::InvalidDeposit);
}

#[test]
fn rejects_zero_capacity() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let args = h.default_args(USDC, 0);
    let mint = h.mint;
    let ix = h.ix_create_event(&host.pubkey(), 1, &mint, args);
    assert_err(h.send(&[ix], &[&host]), ShowUpError::InvalidCapacity);
}

#[test]
fn rejects_bad_times() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let now = h.now();
    let mint = h.mint;
    // (cancel_deadline, start, close)
    let cases = [
        (now, now + DAY, now + DAY + HOUR),           // deadline == now
        (now - 1, now + DAY, now + DAY + HOUR),       // deadline in the past
        (now + DAY + 1, now + DAY, now + DAY + HOUR), // deadline after start
        (now + HOUR, now + DAY, now + DAY),           // start == close
        (now + HOUR, now + DAY, now + DAY - 1),       // close before start
    ];
    for (i, (deadline, start, close)) in cases.into_iter().enumerate() {
        let mut args = h.default_args(USDC, 10);
        args.cancel_deadline = deadline;
        args.start_ts = start;
        args.checkin_close_ts = close;
        let ix = h.ix_create_event(&host.pubkey(), 100 + i as u64, &mint, args);
        assert_err(h.send(&[ix], &[&host]), ShowUpError::InvalidTimes);
    }
}

#[test]
fn accepts_deadline_equal_to_start() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let now = h.now();
    let mut args = h.default_args(USDC, 10);
    args.cancel_deadline = now + DAY;
    args.start_ts = now + DAY;
    args.checkin_close_ts = now + DAY + 1;
    h.create_event_with(&host, 1, args);
}

#[test]
fn eligible_snapshot_true() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    h.verify_host(&host.pubkey(), true);
    // exactly the minimum counts
    let event = h.create_event(&host, 1, DEFAULT_MIN_REP, 10);
    assert!(h.event(&event).reputation_eligible);
}

#[test]
fn eligible_false_unverified() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, 10 * USDC, 10);
    assert!(!h.event(&event).reputation_eligible);
}

#[test]
fn eligible_false_below_min() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    h.verify_host(&host.pubkey(), true);
    let event = h.create_event(&host, 1, DEFAULT_MIN_REP - 1, 10);
    assert!(!h.event(&event).reputation_eligible);
}

#[test]
fn config_change_does_not_alter_existing_event() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    h.verify_host(&host.pubkey(), true);
    let eligible = h.create_event(&host, 1, 2 * USDC, 10);
    let (host2, _) = h.user(0);
    let ineligible = h.create_event(&host2, 1, 2 * USDC, 10);

    // Raise the minimum, unverify host 1, verify host 2.
    let admin = h.admin.insecure_clone();
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(0), Some(100 * USDC), None);
    assert_ok(h.send(&[ix], &[&admin]));
    h.verify_host(&host.pubkey(), false);
    h.verify_host(&host2.pubkey(), true);

    assert!(h.event(&eligible).reputation_eligible);
    assert!(!h.event(&ineligible).reputation_eligible);
    assert_eq!(h.event(&eligible).fee_bps, DEFAULT_FEE_BPS);
    assert_eq!(h.event(&ineligible).fee_bps, DEFAULT_FEE_BPS);
}

#[test]
fn set_scanner_key_host_only() {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let (stranger, _) = h.user(0);
    let event = h.create_event(&host, 1, USDC, 10);
    let door = Keypair::new().pubkey();

    let ix = h.ix_set_scanner_key(&stranger.pubkey(), &event, &door);
    assert_err(h.send(&[ix], &[&stranger]), ShowUpError::Unauthorized);

    let ix = h.ix_set_scanner_key(&host.pubkey(), &event, &door);
    assert_ok(h.send(&[ix], &[&host]));
    assert_eq!(h.event(&event).scanner_key, door);
}
