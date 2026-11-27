mod common;

use common::*;
use showup::{error::ShowUpError, state::RegStatus, CHECKIN_OPENS_BEFORE_START_SECS};
use solana_keypair::Keypair;
use solana_signer::Signer;

/// Event with a door scanner key and one registered attendee.
fn setup() -> (H, Keypair, Keypair, anchor_lang::prelude::Pubkey, Keypair) {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let (scanner, _) = h.user(0);
    let mut args = h.default_args(5 * USDC, 10);
    args.scanner_key = scanner.pubkey();
    let event = h.create_event_with(&host, 1, args);
    let (a, _) = h.attendee(&event);
    (h, host, scanner, event, a)
}

#[test]
fn scanner_can_check_in() {
    let (mut h, _host, scanner, event, a) = setup();
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&scanner, &event, &a.pubkey()));
}

#[test]
fn host_can_check_in() {
    let (mut h, host, _scanner, event, a) = setup();
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
}

#[test]
fn stranger_cannot() {
    let (mut h, _host, _scanner, event, a) = setup();
    let (stranger, _) = h.user(0);
    h.warp_to_start(&event);
    assert_err(
        h.try_check_in(&stranger, &event, &a.pubkey()),
        ShowUpError::Unauthorized,
    );
    // Attendees can't check themselves in either.
    assert_err(
        h.try_check_in(&a, &event, &a.pubkey()),
        ShowUpError::Unauthorized,
    );
}

#[test]
fn new_scanner_key_replaces_old() {
    let (mut h, host, old_scanner, event, a) = setup();
    let (new_scanner, _) = h.user(0);
    let ix = h.ix_set_scanner_key(&host.pubkey(), &event, &new_scanner.pubkey());
    assert_ok(h.send(&[ix], &[&host]));
    h.warp_to_start(&event);
    assert_err(
        h.try_check_in(&old_scanner, &event, &a.pubkey()),
        ShowUpError::Unauthorized,
    );
    assert_ok(h.try_check_in(&new_scanner, &event, &a.pubkey()));
}

#[test]
fn too_early_fails() {
    let (mut h, _host, scanner, event, a) = setup();
    let start = h.event(&event).start_ts;
    h.warp_to(start - CHECKIN_OPENS_BEFORE_START_SECS - 1);
    assert_err(
        h.try_check_in(&scanner, &event, &a.pubkey()),
        ShowUpError::CheckInNotOpen,
    );
}

#[test]
fn opens_exactly_2h_before() {
    let (mut h, _host, scanner, event, a) = setup();
    let start = h.event(&event).start_ts;
    h.warp_to(start - 7200);
    assert_ok(h.try_check_in(&scanner, &event, &a.pubkey()));
}

#[test]
fn after_close_fails() {
    let (mut h, _host, scanner, event, a) = setup();
    let close = h.event(&event).checkin_close_ts;
    h.warp_to(close + 1);
    assert_err(
        h.try_check_in(&scanner, &event, &a.pubkey()),
        ShowUpError::CheckInClosed,
    );
}

#[test]
fn at_close_ok() {
    let (mut h, _host, scanner, event, a) = setup();
    let close = h.event(&event).checkin_close_ts;
    h.warp_to(close);
    assert_ok(h.try_check_in(&scanner, &event, &a.pubkey()));
}

#[test]
fn double_check_in_fails() {
    let (mut h, _host, scanner, event, a) = setup();
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&scanner, &event, &a.pubkey()));
    assert_err(
        h.try_check_in(&scanner, &event, &a.pubkey()),
        ShowUpError::AlreadyAttended,
    );
    let e = h.event(&event);
    assert_eq!((e.attended_count, e.attended_deposits), (1, 5 * USDC));
}

#[test]
fn not_open_fails() {
    let (mut h, host, scanner, event, a) = setup();
    // Inside the check-in window but before the start, so the host can still cancel.
    let start = h.event(&event).start_ts;
    h.warp_to(start - HOUR);
    assert_ok(h.try_cancel_event(&host, &event));
    assert_err(
        h.try_check_in(&scanner, &event, &a.pubkey()),
        ShowUpError::EventNotOpen,
    );
}

#[test]
fn registration_from_another_event_fails() {
    let (mut h, host, scanner, event_a, _a) = setup();
    // Same host, second event; attendee registered only there.
    let mut args = h.default_args(USDC, 10);
    args.scanner_key = scanner.pubkey();
    let event_b = h.create_event_with(&host, 2, args);
    let (b, _) = h.attendee(&event_b);
    h.warp_to_start(&event_a);
    // Event A with B's registration from event B.
    let mut ix = h.ix_check_in(&scanner.pubkey(), &event_a, &b.pubkey());
    ix.accounts[2].pubkey = reg_pda(&event_b, &b.pubkey());
    assert_err(h.send(&[ix], &[&scanner]), ShowUpError::NotRegistered);
}

#[test]
fn unregistered_person_fails() {
    let (mut h, _host, scanner, event, _a) = setup();
    let nobody = Keypair::new().pubkey();
    h.warp_to_start(&event);
    assert!(h.try_check_in(&scanner, &event, &nobody).is_err());
}

#[test]
fn sets_attended_counts_and_time() {
    let (mut h, _host, scanner, event, a) = setup();
    // Second attendee on the Trusted band locks 1.25 of the 5.00 base.
    let (b, b_token) = h.user(10 * USDC);
    h.set_profile(&b.pubkey(), 5, 0);
    h.register(&b, &b_token, &event);
    // Third registers but never comes.
    h.attendee(&event);

    let start = h.event(&event).start_ts;
    h.warp_to(start + 600);
    assert_ok(h.try_check_in(&scanner, &event, &a.pubkey()));
    h.warp_to(start + 900);
    assert_ok(h.try_check_in(&scanner, &event, &b.pubkey()));

    let r = h.registration(&event, &a.pubkey());
    assert_eq!(r.status, RegStatus::Attended);
    assert_eq!(r.checked_in_at, start + 600);
    assert_eq!(
        h.registration(&event, &b.pubkey()).checked_in_at,
        start + 900
    );

    let e = h.event(&event);
    assert_eq!(e.registered_count, 3);
    assert_eq!(e.attended_count, 2);
    assert_eq!(e.attended_deposits, 5 * USDC + 1_250_000);
    assert_eq!(e.total_deposits, 10 * USDC + 1_250_000);
    // Check-in moves no money.
    assert_eq!(h.balance(&vault_pda(&event)), e.total_deposits);
}
