use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

use crate::{constants::*, error::ShowUpError, program::Showup, state::Config};

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,
    #[account(token::mint = treasury_mint)]
    pub treasury: Account<'info, TokenAccount>,
    pub treasury_mint: Account<'info, Mint>,
    /// Only the program's upgrade authority (the deployer) may initialize.
    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ ShowUpError::Unauthorized)]
    pub program: Program<'info, Showup>,
    #[account(constraint = program_data.upgrade_authority_address == Some(admin.key()) @ ShowUpError::Unauthorized)]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_config(
    ctx: Context<InitializeConfig>,
    fee_bps: u16,
    min_reputation_deposit: u64,
) -> Result<()> {
    require!(fee_bps <= MAX_FEE_BPS, ShowUpError::FeeTooHigh);
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.treasury = ctx.accounts.treasury.key();
    config.treasury_mint = ctx.accounts.treasury_mint.key();
    config.fee_bps = fee_bps;
    config.min_reputation_deposit = min_reputation_deposit;
    config.bump = ctx.bumps.config;
    Ok(())
}
