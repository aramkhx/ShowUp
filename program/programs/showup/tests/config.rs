mod common;

use common::*;
use showup::{error::ShowUpError, state::HostProfile};
use solana_keypair::Keypair;
use solana_signer::Signer;

#[test]
fn init_sets_fields() {
    let h = H::initialized();
    let c = h.config();
    assert_eq!(c.admin, h.admin.pubkey());
    assert_eq!(c.treasury, h.treasury);
    assert_eq!(c.treasury_mint, h.mint);
    assert_eq!(c.fee_bps, 1000);
    assert_eq!(c.min_reputation_deposit, 2 * USDC);
}

#[test]
fn init_rejects_fee_over_max() {
    let mut h = H::new();
    let admin = h.admin.insecure_clone();
    let ix = h.ix_initialize_config(&admin.pubkey(), &h.treasury, &h.mint, 1001, 0);
    assert_err(h.send(&[ix], &[&admin]), ShowUpError::FeeTooHigh);
}

#[test]
fn init_accepts_fee_at_max() {
    let mut h = H::new();
    let admin = h.admin.insecure_clone();
    let ix = h.ix_initialize_config(&admin.pubkey(), &h.treasury, &h.mint, 1000, 0);
    assert_ok(h.send(&[ix], &[&admin]));
}

#[test]
fn init_rejects_non_upgrade_authority() {
    let mut h = H::new();
    let (stranger, _) = h.user(0);
    let ix = h.ix_initialize_config(&stranger.pubkey(), &h.treasury, &h.mint, 1000, 0);
    assert_err(h.send(&[ix], &[&stranger]), ShowUpError::Unauthorized);
}

#[test]
fn init_rejects_treasury_with_other_mint() {
    let mut h = H::new();
    let admin = h.admin.insecure_clone();
    let other = h.other_mint();
    let ix = h.ix_initialize_config(&admin.pubkey(), &h.treasury, &other, 1000, 0);
    assert!(h.send(&[ix], &[&admin]).is_err());
}

#[test]
fn init_twice_fails() {
    let mut h = H::initialized();
    let admin = h.admin.insecure_clone();
    let ix = h.ix_initialize_config(&admin.pubkey(), &h.treasury, &h.mint, 500, 0);
    assert!(h.send(&[ix], &[&admin]).is_err());
    assert_eq!(h.config().fee_bps, 1000);
}

#[test]
fn update_changes_fields() {
    let mut h = H::initialized();
    let admin = h.admin.insecure_clone();
    let (_other_owner, new_treasury) = h.user(0);
    let ix = h.ix_update_config(
        &admin.pubkey(),
        Some(new_treasury),
        Some(500),
        Some(3 * USDC),
        None,
    );
    assert_ok(h.send(&[ix], &[&admin]));
    let c = h.config();
    assert_eq!(c.fee_bps, 500);
    assert_eq!(c.min_reputation_deposit, 3 * USDC);
    assert_eq!(c.treasury, new_treasury);
    assert_eq!(c.admin, admin.pubkey());
}

#[test]
fn update_rejects_non_admin() {
    let mut h = H::initialized();
    let (stranger, _) = h.user(0);
    let ix = h.ix_update_config(&stranger.pubkey(), None, Some(0), None, None);
    assert_err(h.send(&[ix], &[&stranger]), ShowUpError::Unauthorized);
}

#[test]
fn update_rejects_fee_over_max() {
    let mut h = H::initialized();
    let admin = h.admin.insecure_clone();
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(1001), None, None);
    assert_err(h.send(&[ix], &[&admin]), ShowUpError::FeeTooHigh);
    let ix = h.ix_update_config(&admin.pubkey(), None, Some(u16::MAX), None, None);
    assert_err(h.send(&[ix], &[&admin]), ShowUpError::FeeTooHigh);
    assert_eq!(h.config().fee_bps, 1000);
}

#[test]
fn update_rejects_treasury_wrong_mint() {
    let mut h = H::initialized();
    let admin = h.admin.insecure_clone();
    let other = h.other_mint();
    let wrong = h.token_account(&admin.pubkey(), &other);
    let ix = h.ix_update_config(&admin.pubkey(), Some(wrong), None, None, None);
    assert_err(h.send(&[ix], &[&admin]), ShowUpError::TreasuryMintMismatch);
}

#[test]
fn admin_handover_works() {
    let mut h = H::initialized();
    let old = h.admin.insecure_clone();
    let (new_admin, _) = h.user(0);
    let ix = h.ix_update_config(&old.pubkey(), None, None, None, Some(new_admin.pubkey()));
    assert_ok(h.send(&[ix], &[&old]));
    assert_eq!(h.config().admin, new_admin.pubkey());

    // The old admin is locked out; the new one works.
    let ix = h.ix_update_config(&old.pubkey(), None, Some(100), None, None);
    assert_err(h.send(&[ix], &[&old]), ShowUpError::Unauthorized);
    let ix = h.ix_update_config(&new_admin.pubkey(), None, Some(100), None, None);
    assert_ok(h.send(&[ix], &[&new_admin]));
    assert_eq!(h.config().fee_bps, 100);
}

#[test]
fn set_host_verified_admin_only() {
    let mut h = H::initialized();
    let (stranger, _) = h.user(0);
    let host = Keypair::new().pubkey();
    let ix = h.ix_set_host_verified(&stranger.pubkey(), &host, true);
    assert_err(h.send(&[ix], &[&stranger]), ShowUpError::Unauthorized);
    assert!(!h.exists(&host_pda(&host)));
}

#[test]
fn set_host_verified_creates_profile_admin_pays() {
    let mut h = H::initialized();
    let host = Keypair::new().pubkey();
    let before = h.lamports(&h.admin.pubkey());
    h.verify_host(&host, true);
    assert!(h.lamports(&h.admin.pubkey()) < before);

    let p: HostProfile = h.fetch(&host_pda(&host));
    assert_eq!(p.host, host);
    assert!(p.verified);

    h.verify_host(&host, false);
    let p: HostProfile = h.fetch(&host_pda(&host));
    assert!(!p.verified);
}
