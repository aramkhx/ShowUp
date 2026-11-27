use anchor_lang::prelude::*;

#[error_code]
pub enum ShowUpError {
    #[msg("Fee is above the 10% cap")]
    FeeTooHigh,
    #[msg("This signer is not allowed to do that")]
    Unauthorized,
    #[msg("Events must use the ShowUp USDC mint")]
    WrongMint,
    #[msg("The treasury must hold the same mint")]
    TreasuryMintMismatch,
    #[msg("Deposit must be more than zero")]
    InvalidDeposit,
    #[msg("Capacity must be more than zero")]
    InvalidCapacity,
    #[msg("Times must satisfy now < cancel deadline <= start < check-in close")]
    InvalidTimes,
    #[msg("The event is not open")]
    EventNotOpen,
    #[msg("The event is not finalized")]
    EventNotFinalized,
    #[msg("The event has already started")]
    EventStarted,
    #[msg("The event is full")]
    EventFull,
    #[msg("Hosts can't RSVP to their own event")]
    HostCannotRegister,
    #[msg("This RSVP is not in the registered state")]
    NotRegistered,
    #[msg("Already checked in")]
    AlreadyAttended,
    #[msg("Check-in is not open yet")]
    CheckInNotOpen,
    #[msg("Check-in has closed")]
    CheckInClosed,
    #[msg("Free cancellation has ended")]
    CancelDeadlinePassed,
    #[msg("Check-in is still open")]
    CheckInStillOpen,
    #[msg("Nobody attended this event")]
    NoAttendees,
    #[msg("This person didn't come: use mark_no_show")]
    IsNoShow,
    #[msg("Some RSVPs are not settled yet")]
    Unresolved,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}
