use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ShowUpError,
    state::{Event, EventStatus, RegStatus, Registration},
};

#[derive(Accounts)]
pub struct CheckIn<'info> {
    /// The event's scanner key (door phone) or the host.
    pub checker: Signer<'info>,
    #[account(mut)]
    pub event: Account<'info, Event>,
    #[account(mut, has_one = event @ ShowUpError::NotRegistered)]
    pub registration: Account<'info, Registration>,
}

pub fn handle_check_in(ctx: Context<CheckIn>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let checker = ctx.accounts.checker.key();
    let event = &mut ctx.accounts.event;
    require!(
        checker == event.scanner_key || checker == event.host,
        ShowUpError::Unauthorized
    );
    require!(event.status == EventStatus::Open, ShowUpError::EventNotOpen);
    let opens_at = event
        .start_ts
        .checked_sub(CHECKIN_OPENS_BEFORE_START_SECS)
        .ok_or(ShowUpError::MathOverflow)?;
    require!(now >= opens_at, ShowUpError::CheckInNotOpen);
    require!(now <= event.checkin_close_ts, ShowUpError::CheckInClosed);

    let registration = &mut ctx.accounts.registration;
    require!(
        registration.status == RegStatus::Registered,
        ShowUpError::AlreadyAttended
    );
    registration.status = RegStatus::Attended;
    registration.checked_in_at = now;

    event.attended_count = event
        .attended_count
        .checked_add(1)
        .ok_or(ShowUpError::MathOverflow)?;
    event.attended_deposits = event
        .attended_deposits
        .checked_add(registration.deposit)
        .ok_or(ShowUpError::MathOverflow)?;
    Ok(())
}
