mod common;

use common::*;
use showup::{
    error::ShowUpError,
    state::{EventStatus, RegStatus, UserProfile},
};
use solana_keypair::Keypair;
use solana_signer::Signer;

fn setup(base: u64, capacity: u32) -> (H, Keypair, anchor_lang::prelude::Pubkey) {
    let mut h = H::initialized();
    let (host, _) = h.user(0);
    let event = h.create_event(&host, 1, base, capacity);
    (h, host, event)
}

#[test]
fn register_new_pays_100pct() {
    let (mut h, _host, event) = setup(5 * USDC, 10);
    let (a, token) = h.user(20 * USDC);
    let ticket = Keypair::new().pubkey();
    let ix = h.ix_register(&a.pubkey(), &event, &token, &ticket);
    assert_ok(h.send(&[ix], &[&a]));

    assert_eq!(h.balance(&token), 15 * USDC);
    assert_eq!(h.balance(&vault_pda(&event)), 5 * USDC);

    let r = h.registration(&event, &a.pubkey());
    assert_eq!(r.attendee, a.pubkey());
    assert_eq!(r.event, event);
    assert_eq!(r.deposit, 5 * USDC);
    assert_eq!(r.ticket_pubkey, ticket);
    assert_eq!(r.status, RegStatus::Registered);
    assert_eq!(r.checked_in_at, 0);

    let e = h.event(&event);
    assert_eq!((e.registered_count, e.total_deposits), (1, 5 * USDC));

    let p: UserProfile = h.fetch(&profile_pda(&a.pubkey()));
    assert_eq!(
        (p.user, p.attended, p.no_shows, p.created_at),
        (a.pubkey(), 0, 0, T0)
    );
}

#[test]
fn register_tiers() {
    let (mut h, _host, event) = setup(5 * USDC, 10);
    // (attended, no_shows) -> expected deposit
    let cases = [
        ((5, 0), 1_250_000), // Trusted 25%
        ((4, 0), 2_500_000), // Reliable 50% ("came to all 4 of your last events")
        ((4, 1), 2_500_000), // Reliable at exactly 80%
        ((2, 0), 5_000_000), // New 100%
        ((0, 2), 7_500_000), // Flaky 150%
    ];
    for ((attended, no_shows), want) in cases {
        let (a, token) = h.user(20 * USDC);
        h.set_profile(&a.pubkey(), attended, no_shows);
        h.register(&a, &token, &event);
        assert_eq!(
            h.registration(&event, &a.pubkey()).deposit,
            want,
            "record {attended}/{no_shows}"
        );
        assert_eq!(h.balance(&token), 20 * USDC - want);
        // Registering never changes the record.
        let p: UserProfile = h.fetch(&profile_pda(&a.pubkey()));
        assert_eq!((p.attended, p.no_shows), (attended, no_shows));
    }
    let e = h.event(&event);
    assert_eq!(e.registered_count, 5);
    assert_eq!(
        e.total_deposits,
        1_250_000 + 2_500_000 * 2 + 5_000_000 + 7_500_000
    );
    assert_eq!(h.balance(&vault_pda(&event)), e.total_deposits);
}

#[test]
fn host_cannot_register() {
    let mut h = H::initialized();
    let (host, host_token) = h.user(20 * USDC);
    let event = h.create_event(&host, 1, USDC, 10);
    assert_err(
        h.try_register(&host, &host_token, &event),
        ShowUpError::HostCannotRegister,
    );
}

#[test]
fn capacity_enforced() {
    let (mut h, _host, event) = setup(USDC, 2);
    h.attendee(&event);
    h.attendee(&event);
    let (c, token) = h.user(10 * USDC);
    assert_err(h.try_register(&c, &token, &event), ShowUpError::EventFull);
    assert_eq!(h.event(&event).registered_count, 2);
}

#[test]
fn register_after_start_fails() {
    let (mut h, _host, event) = setup(USDC, 10);
    let start = h.event(&event).start_ts;
    let (a, token) = h.user(10 * USDC);
    h.warp_to(start);
    assert_err(
        h.try_register(&a, &token, &event),
        ShowUpError::EventStarted,
    );
    h.warp_to(start - 1);
    assert_ok(h.try_register(&a, &token, &event));
}

#[test]
fn register_not_open_fails() {
    for status in [EventStatus::Cancelled, EventStatus::Finalized] {
        let (mut h, host, event) = setup(USDC, 10);
        if status == EventStatus::Cancelled {
            assert_ok(h.try_cancel_event(&host, &event));
        } else {
            h.warp_past_close(&event);
            assert_ok(h.try_finalize(&event));
        }
        assert_eq!(h.event(&event).status, status);
        let (a, token) = h.user(10 * USDC);
        assert_err(
            h.try_register(&a, &token, &event),
            ShowUpError::EventNotOpen,
        );
    }
}

#[test]
fn double_register_fails() {
    let (mut h, _host, event) = setup(USDC, 10);
    let (a, token) = h.attendee(&event);
    assert!(h.try_register(&a, &token, &event).is_err());
    let e = h.event(&event);
    assert_eq!((e.registered_count, e.total_deposits), (1, USDC));
}

#[test]
fn register_without_enough_usdc_fails() {
    let (mut h, _host, event) = setup(5 * USDC, 10);
    let (a, token) = h.user(5 * USDC - 1);
    assert!(h.try_register(&a, &token, &event).is_err());
    assert!(!h.exists(&reg_pda(&event, &a.pubkey())));
}

#[test]
fn register_from_someone_elses_token_account_fails() {
    let (mut h, _host, event) = setup(USDC, 10);
    let (_victim, victim_token) = h.user(10 * USDC);
    let (thief, _) = h.user(0);
    assert!(h.try_register(&thief, &victim_token, &event).is_err());
    assert_eq!(h.balance(&victim_token), 10 * USDC);
}

#[test]
fn update_ticket_key_attendee_only() {
    let (mut h, _host, event) = setup(USDC, 10);
    let (a, _) = h.attendee(&event);
    let (stranger, _) = h.user(0);
    let reg = reg_pda(&event, &a.pubkey());
    let new_key = Keypair::new().pubkey();

    let ix = h.ix_update_ticket_key(&stranger.pubkey(), &event, &reg, &new_key);
    assert_err(h.send(&[ix], &[&stranger]), ShowUpError::Unauthorized);

    let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &new_key);
    assert_ok(h.send(&[ix], &[&a]));
    assert_eq!(h.registration(&event, &a.pubkey()).ticket_pubkey, new_key);
}

#[test]
fn update_ticket_key_fails_after_close() {
    let (mut h, _host, event) = setup(USDC, 10);
    let (a, _) = h.attendee(&event);
    let reg = reg_pda(&event, &a.pubkey());
    let close = h.event(&event).checkin_close_ts;

    h.warp_to(close);
    let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &Keypair::new().pubkey());
    assert_ok(h.send(&[ix], &[&a]));

    h.warp_to(close + 1);
    let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &Keypair::new().pubkey());
    assert_err(h.send(&[ix], &[&a]), ShowUpError::CheckInClosed);
}

#[test]
fn update_ticket_key_fails_when_attended() {
    let (mut h, host, event) = setup(USDC, 10);
    let (a, _) = h.attendee(&event);
    h.warp_to_start(&event);
    assert_ok(h.try_check_in(&host, &event, &a.pubkey()));
    let reg = reg_pda(&event, &a.pubkey());
    let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &Keypair::new().pubkey());
    assert_err(h.send(&[ix], &[&a]), ShowUpError::NotRegistered);
}

#[test]
fn update_ticket_key_fails_when_not_open() {
    let (mut h, host, event) = setup(USDC, 10);
    let (a, _) = h.attendee(&event);
    assert_ok(h.try_cancel_event(&host, &event));
    let reg = reg_pda(&event, &a.pubkey());
    let ix = h.ix_update_ticket_key(&a.pubkey(), &event, &reg, &Keypair::new().pubkey());
    assert_err(h.send(&[ix], &[&a]), ShowUpError::EventNotOpen);
}
