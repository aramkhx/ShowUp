use anchor_lang::prelude::*;
use anchor_spl::token::{transfer_checked, Mint, Token, TokenAccount, TransferChecked};

use crate::{
    constants::*,
    error::ShowUpError,
    math::{tier_deposit, tier_for},
    state::{Event, EventStatus, RegStatus, Registration, UserProfile},
};

#[derive(Accounts)]
pub struct Register<'info> {
    #[account(mut)]
    pub attendee: Signer<'info>,
    #[account(mut)]
    pub event: Account<'info, Event>,
    #[account(address = event.mint @ ShowUpError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_SEED, event.key().as_ref()],
        bump = event.vault_bump
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = mint, token::authority = attendee)]
    pub attendee_token: Account<'info, TokenAccount>,
    /// Created on first RSVP; the attendee pays.
    #[account(
        init_if_needed,
        payer = attendee,
        space = 8 + UserProfile::INIT_SPACE,
        seeds = [PROFILE_SEED, attendee.key().as_ref()],
        bump
    )]
    pub profile: Account<'info, UserProfile>,
    #[account(
        init,
        payer = attendee,
        space = 8 + Registration::INIT_SPACE,
        seeds = [REG_SEED, event.key().as_ref(), attendee.key().as_ref()],
        bump
    )]
    pub registration: Account<'info, Registration>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_register(ctx: Context<Register>, ticket_pubkey: Pubkey) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let attendee = ctx.accounts.attendee.key();
    let event = &ctx.accounts.event;
    require!(attendee != event.host, ShowUpError::HostCannotRegister);
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    require!(now < event.start_ts, ShowUpError::EventStarted);
    require!(
        event.registered_count < event.capacity,
        ShowUpError::EventFull
    );

    let profile = &mut ctx.accounts.profile;
    if profile.user == Pubkey::default() {
        profile.user = attendee;
        profile.created_at = now;
        profile.bump = ctx.bumps.profile;
    }

    // Reliability band sets the price, computed here from the on-chain record.
    let tier = tier_for(profile.attended, profile.no_shows);
    let deposit = tier_deposit(event.base_deposit, tier)?;

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.attendee_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.attendee.to_account_info(),
            },
        ),
        deposit,
        ctx.accounts.mint.decimals,
    )?;

    let event_key = ctx.accounts.event.key();
    ctx.accounts.registration.set_inner(Registration {
        attendee,
        event: event_key,
        deposit,
        ticket_pubkey,
        status: RegStatus::Registered,
        checked_in_at: 0,
        bump: ctx.bumps.registration,
    });

    let event = &mut ctx.accounts.event;
    event.registered_count = event
        .registered_count
        .checked_add(1)
        .ok_or(ShowUpError::MathOverflow)?;
    event.total_deposits = event
        .total_deposits
        .checked_add(deposit)
        .ok_or(ShowUpError::MathOverflow)?;
    Ok(())
}
