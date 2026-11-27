use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;

use crate::{constants::*, error::ShowUpError, state::Config};

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ ShowUpError::Unauthorized
    )]
    pub config: Account<'info, Config>,
    /// Pass to move the treasury. Must hold the same mint.
    #[account(constraint = new_treasury.mint == config.treasury_mint @ ShowUpError::TreasuryMintMismatch)]
    pub new_treasury: Option<Account<'info, TokenAccount>>,
}

pub fn handle_update_config(
    ctx: Context<UpdateConfig>,
    fee_bps: Option<u16>,
    min_reputation_deposit: Option<u64>,
    new_admin: Option<Pubkey>,
) -> Result<()> {
    let config = &mut ctx.accounts.config;
    if let Some(fee_bps) = fee_bps {
        require!(fee_bps <= MAX_FEE_BPS, ShowUpError::FeeTooHigh);
        config.fee_bps = fee_bps;
    }
    if let Some(min) = min_reputation_deposit {
        config.min_reputation_deposit = min;
    }
    if let Some(new_treasury) = &ctx.accounts.new_treasury {
        config.treasury = new_treasury.key();
    }
    if let Some(new_admin) = new_admin {
        config.admin = new_admin;
    }
    Ok(())
}
