use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ShowUpError,
    events::NoShowMarked,
    state::{Event, EventStatus, RegStatus, Registration, UserProfile},
};

#[derive(Accounts)]
pub struct MarkNoShow<'info> {
    /// Anyone. Receives the Registration's rent for doing the work.
    #[account(mut)]
    pub caller: Signer<'info>,
    #[account(mut)]
    pub event: Account<'info, Event>,
    #[account(
        mut,
        close = caller,
        has_one = event @ ShowUpError::NotRegistered
    )]
    pub registration: Account<'info, Registration>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, registration.attendee.as_ref()],
        bump = profile.bump
    )]
    pub profile: Account<'info, UserProfile>,
}

/// Resolves a no-show after finalize. Their deposit already sits in the bonus pool.
pub fn handle_mark_no_show(ctx: Context<MarkNoShow>) -> Result<()> {
    let event = &mut ctx.accounts.event;
    require!(
        event.status == EventStatus::Finalized,
        ShowUpError::EventNotFinalized
    );
    // Nobody attended means everyone is refunded through claim instead.
    require!(event.attended_count > 0, ShowUpError::NoAttendees);
    let registration = &ctx.accounts.registration;
    require!(
        registration.status == RegStatus::Registered,
        ShowUpError::AlreadyAttended
    );

    if event.reputation_eligible {
        let profile = &mut ctx.accounts.profile;
        profile.no_shows = profile
            .no_shows
            .checked_add(1)
            .ok_or(ShowUpError::MathOverflow)?;
    }
    event.resolved_count = event
        .resolved_count
        .checked_add(1)
        .ok_or(ShowUpError::MathOverflow)?;

    emit!(NoShowMarked {
        event: event.key(),
        attendee: registration.attendee,
        deposit: registration.deposit,
        reputation: event.reputation_eligible,
    });
    Ok(())
}
