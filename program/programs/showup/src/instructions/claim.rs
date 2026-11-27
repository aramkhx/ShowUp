use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

use crate::{
    constants::*,
    error::ShowUpError,
    events::Claimed,
    math::payout,
    state::{Event, EventStatus, RegStatus, Registration, UserProfile},
    vault::pay_from_vault,
};

#[derive(Accounts)]
pub struct Claim<'info> {
    /// Anyone. Pays for the attendee's token account if it's missing.
    #[account(mut)]
    pub caller: Signer<'info>,
    /// CHECK: must be the Registration's attendee; only receives funds and rent.
    #[account(mut, address = registration.attendee @ ShowUpError::Unauthorized)]
    pub attendee: UncheckedAccount<'info>,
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
    /// Funds always go to the attendee's associated token account.
    #[account(
        init_if_needed,
        payer = caller,
        associated_token::mint = mint,
        associated_token::authority = attendee,
        associated_token::token_program = token_program
    )]
    pub attendee_token: Account<'info, TokenAccount>,
    /// Closed; rent goes back to the attendee.
    #[account(
        mut,
        close = attendee,
        has_one = event @ ShowUpError::NotRegistered
    )]
    pub registration: Account<'info, Registration>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, registration.attendee.as_ref()],
        bump = profile.bump
    )]
    pub profile: Account<'info, UserProfile>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

/// Permissionless. Pays a refund (cancelled / nobody came) or deposit + pro-rata share.
pub fn handle_claim(ctx: Context<Claim>) -> Result<()> {
    let event = &ctx.accounts.event;
    let registration = &ctx.accounts.registration;
    let deposit = registration.deposit;

    let refund = match event.status {
        EventStatus::Cancelled => true,
        EventStatus::Finalized => event.attended_count == 0,
        EventStatus::Open => return err!(ShowUpError::EventNotFinalized),
    };

    let amount = if refund {
        deposit
    } else {
        // Someone attended: only people who came can claim; no-shows use mark_no_show.
        require!(
            registration.status == RegStatus::Attended,
            ShowUpError::IsNoShow
        );
        payout(deposit, event.distributable, event.attended_deposits)?
    };

    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.event,
        &ctx.accounts.vault,
        &ctx.accounts.mint,
        ctx.accounts.attendee_token.to_account_info(),
        amount,
    )?;

    let event = &mut ctx.accounts.event;
    if !refund && event.reputation_eligible {
        let profile = &mut ctx.accounts.profile;
        profile.attended = profile
            .attended
            .checked_add(1)
            .ok_or(ShowUpError::MathOverflow)?;
    }
    event.resolved_count = event
        .resolved_count
        .checked_add(1)
        .ok_or(ShowUpError::MathOverflow)?;

    emit!(Claimed {
        event: event.key(),
        attendee: ctx.accounts.attendee.key(),
        deposit,
        payout: amount,
        refund,
    });
    Ok(())
}
