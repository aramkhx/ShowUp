//! Pure money and reputation math. No accounts, so it is unit-tested directly.
//! All intermediate math is u128, checked, and floors.

use anchor_lang::prelude::*;

use crate::{constants::BPS_DENOMINATOR, error::ShowUpError};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Tier {
    Trusted,
    Reliable,
    New,
    Flaky,
}

impl Tier {
    /// Percent of the base deposit this tier locks.
    pub fn deposit_pct(self) -> u64 {
        match self {
            Tier::Trusted => 25,
            Tier::Reliable => 50,
            Tier::New => 100,
            Tier::Flaky => 150,
        }
    }
}

/// Tier from a wallet's record, checked in order Trusted, Reliable, Flaky, New.
/// Show rate comparisons use integers: attended * 100 >= pct * total.
pub fn tier_for(attended: u32, no_shows: u32) -> Tier {
    let a = attended as u64;
    let total = a + no_shows as u64;
    if a >= 5 && a * 100 >= 95 * total {
        Tier::Trusted
    } else if a >= 3 && a * 100 >= 80 * total {
        Tier::Reliable
    } else if total >= 2 && a * 100 < 50 * total {
        Tier::Flaky
    } else {
        Tier::New
    }
}

/// Deposit for a tier: base * pct / 100, floored, but never below 1 base unit
/// (so attended_deposits > 0 whenever someone attended).
pub fn tier_deposit(base: u64, tier: Tier) -> Result<u64> {
    let raw = (base as u128)
        .checked_mul(tier.deposit_pct() as u128)
        .ok_or(ShowUpError::MathOverflow)?
        / 100;
    let deposit = u64::try_from(raw).map_err(|_| ShowUpError::MathOverflow)?;
    Ok(deposit.max(1))
}

/// Split at finalize. Returns (fee, distributable).
/// forfeited = total - attended; fee = forfeited * fee_bps / 10000.
pub fn split_forfeit(total: u64, attended: u64, fee_bps: u16) -> Result<(u64, u64)> {
    let forfeited = total
        .checked_sub(attended)
        .ok_or(ShowUpError::MathOverflow)?;
    let fee = (forfeited as u128)
        .checked_mul(fee_bps as u128)
        .ok_or(ShowUpError::MathOverflow)?
        / BPS_DENOMINATOR as u128;
    let fee = u64::try_from(fee).map_err(|_| ShowUpError::MathOverflow)?;
    let distributable = forfeited
        .checked_sub(fee)
        .ok_or(ShowUpError::MathOverflow)?;
    Ok((fee, distributable))
}

/// payout = deposit + distributable * deposit / attended_deposits (floored).
pub fn payout(deposit: u64, distributable: u64, attended_deposits: u64) -> Result<u64> {
    require!(attended_deposits > 0, ShowUpError::MathOverflow);
    let share = (distributable as u128)
        .checked_mul(deposit as u128)
        .ok_or(ShowUpError::MathOverflow)?
        / attended_deposits as u128;
    let share = u64::try_from(share).map_err(|_| ShowUpError::MathOverflow)?;
    Ok(deposit
        .checked_add(share)
        .ok_or(ShowUpError::MathOverflow)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    const USDC: u64 = 1_000_000;

    #[test]
    fn tier_order_trusted_beats_reliable() {
        assert_eq!(tier_for(5, 0), Tier::Trusted);
    }

    #[test]
    fn reliable_at_80pct() {
        assert_eq!(tier_for(4, 1), Tier::Reliable);
        assert_eq!(tier_for(3, 0), Tier::Reliable);
    }

    #[test]
    fn trusted_needs_95pct() {
        // 19 of 21 = 90.5%: Reliable, not Trusted
        assert_eq!(tier_for(19, 2), Tier::Reliable);
        // 19 of 20 = exactly 95%: Trusted
        assert_eq!(tier_for(19, 1), Tier::Trusted);
    }

    #[test]
    fn flaky_needs_two_events() {
        assert_eq!(tier_for(0, 1), Tier::New);
        assert_eq!(tier_for(0, 2), Tier::Flaky);
        assert_eq!(tier_for(1, 2), Tier::Flaky);
        // exactly 50% is not Flaky
        assert_eq!(tier_for(1, 1), Tier::New);
    }

    #[test]
    fn new_by_default() {
        assert_eq!(tier_for(0, 0), Tier::New);
        assert_eq!(tier_for(2, 0), Tier::New);
    }

    #[test]
    fn deposit_pcts() {
        let base = 5 * USDC;
        assert_eq!(tier_deposit(base, Tier::Trusted).unwrap(), 1_250_000);
        assert_eq!(tier_deposit(base, Tier::Reliable).unwrap(), 2_500_000);
        assert_eq!(tier_deposit(base, Tier::New).unwrap(), 5_000_000);
        assert_eq!(tier_deposit(base, Tier::Flaky).unwrap(), 7_500_000);
    }

    #[test]
    fn deposit_never_zero() {
        assert_eq!(tier_deposit(1, Tier::Trusted).unwrap(), 1);
    }

    #[test]
    fn split_example() {
        // 10 people x 5 USDC, 7 attend, fee 10%
        assert_eq!(
            split_forfeit(50 * USDC, 35 * USDC, 1000).unwrap(),
            (1_500_000, 13_500_000)
        );
    }

    #[test]
    fn split_zero_fee_when_nobody_forfeits() {
        assert_eq!(split_forfeit(35 * USDC, 35 * USDC, 1000).unwrap(), (0, 0));
    }

    #[test]
    fn payout_example() {
        assert_eq!(payout(5 * USDC, 13_500_000, 35 * USDC).unwrap(), 6_928_571);
    }

    #[test]
    fn payout_never_below_deposit() {
        // Deterministic pseudo-random inputs (LCG), no extra dependencies.
        let mut seed: u64 = 0x5eed_1234_abcd_0001;
        let mut next = || {
            seed = seed
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            seed >> 16
        };
        for _ in 0..10_000 {
            let attended_deposits = next() % (1_000_000 * USDC) + 1;
            let deposit = next() % attended_deposits + 1;
            let deposit = deposit.min(attended_deposits);
            let distributable = next() % (1_000_000 * USDC);
            let p = payout(deposit, distributable, attended_deposits).unwrap();
            assert!(p >= deposit);
            assert!(p - deposit <= distributable);
        }
    }

    #[test]
    fn no_overflow_at_u64_max() {
        assert!(payout(u64::MAX, u64::MAX, u64::MAX).is_err());
        assert!(split_forfeit(1, 2, 1000).is_err());
        assert!(payout(1, 1, 0).is_err());
        assert!(tier_deposit(u64::MAX, Tier::Flaky).is_err());
    }
}
