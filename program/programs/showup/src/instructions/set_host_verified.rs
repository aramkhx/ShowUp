use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ShowUpError,
    state::{Config, HostProfile},
};

#[derive(Accounts)]
#[instruction(host: Pubkey)]
pub struct SetHostVerified<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ ShowUpError::Unauthorized
    )]
    pub config: Account<'info, Config>,
    /// Created if missing; the admin pays.
    #[account(
        init_if_needed,
        payer = admin,
        space = 8 + HostProfile::INIT_SPACE,
        seeds = [HOST_SEED, host.as_ref()],
        bump
    )]
    pub host_profile: Account<'info, HostProfile>,
    pub system_program: Program<'info, System>,
}

pub fn handle_set_host_verified(
    ctx: Context<SetHostVerified>,
    host: Pubkey,
    verified: bool,
) -> Result<()> {
    let profile = &mut ctx.accounts.host_profile;
    profile.host = host;
    profile.bump = ctx.bumps.host_profile;
    profile.verified = verified;
    Ok(())
}
