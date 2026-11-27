//! LiteSVM harness shared by the integration tests.
#![allow(dead_code)]

use {
    anchor_lang::{
        prelude::{Clock, Pubkey},
        solana_program::{bpf_loader_upgradeable, instruction::Instruction, system_program},
        AccountDeserialize, AccountSerialize, InstructionData, Space, ToAccountMetas,
    },
    anchor_spl::{associated_token, token},
    litesvm::LiteSVM,
    litesvm_token::{
        get_spl_account, spl_token::state::Account as SplAccount, CreateAssociatedTokenAccount,
        CreateMint, MintTo,
    },
    showup::{error::ShowUpError, state::*, CreateEventArgs},
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

pub const USDC: u64 = 1_000_000;
/// Arbitrary fixed start time for every test.
pub const T0: i64 = 1_800_000_000;
pub const HOUR: i64 = 3600;
pub const DAY: i64 = 24 * HOUR;
pub const DEFAULT_FEE_BPS: u16 = 1000;
pub const DEFAULT_MIN_REP: u64 = 2 * USDC;

pub type TxResult = Result<(), String>;

pub struct H {
    pub svm: LiteSVM,
    pub admin: Keypair,
    pub mint_authority: Keypair,
    pub mint: Pubkey,
    pub treasury: Pubkey,
}

// ---------- PDAs ----------

pub fn pid() -> Pubkey {
    showup::id()
}
pub fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[showup::CONFIG_SEED], &pid()).0
}
pub fn host_pda(host: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[showup::HOST_SEED, host.as_ref()], &pid()).0
}
pub fn event_pda(host: &Pubkey, event_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[showup::EVENT_SEED, host.as_ref(), &event_id.to_le_bytes()],
        &pid(),
    )
    .0
}
pub fn vault_pda(event: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[showup::VAULT_SEED, event.as_ref()], &pid()).0
}
pub fn reg_pda(event: &Pubkey, attendee: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[showup::REG_SEED, event.as_ref(), attendee.as_ref()],
        &pid(),
    )
    .0
}
pub fn profile_pda(user: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[showup::PROFILE_SEED, user.as_ref()], &pid()).0
}
pub fn program_data_pda() -> Pubkey {
    Pubkey::find_program_address(&[pid().as_ref()], &bpf_loader_upgradeable::ID).0
}
pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    associated_token::get_associated_token_address(owner, mint)
}

fn ix(data: impl InstructionData, accounts: impl ToAccountMetas) -> Instruction {
    Instruction::new_with_bytes(pid(), &data.data(), accounts.to_account_metas(None))
}

// ---------- Errors ----------

pub fn code(e: ShowUpError) -> u32 {
    anchor_lang::error::ERROR_CODE_OFFSET + e as u32
}

/// Assert a transaction failed with this ShowUp error.
#[track_caller]
pub fn assert_err(res: TxResult, e: ShowUpError) {
    let want = format!("Custom({})", code(e));
    match res {
        Ok(()) => panic!("expected {e:?} ({want}), but the transaction succeeded"),
        Err(msg) => assert!(msg.contains(&want), "expected {e:?} ({want}), got:\n{msg}"),
    }
}

#[track_caller]
pub fn assert_ok(res: TxResult) {
    if let Err(msg) = res {
        panic!("transaction failed:\n{msg}");
    }
}

// ---------- Harness ----------

impl H {
    /// Program loaded, admin set as upgrade authority, 6-decimal USDC mint,
    /// admin-owned treasury ATA, clock at T0. Config is NOT initialized.
    pub fn new() -> Self {
        let mut svm = LiteSVM::new();
        let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/showup.so"));
        svm.add_program(pid(), bytes).unwrap();

        let admin = Keypair::new();
        svm.airdrop(&admin.pubkey(), 100_000_000_000).unwrap();

        // LiteSVM deploys with no upgrade authority. Make the admin the authority:
        // ProgramData layout = u32 tag | u64 slot | u8 option tag | 32-byte pubkey.
        let pd = program_data_pda();
        let mut acc = svm.get_account(&pd).unwrap();
        acc.data[12] = 1;
        acc.data[13..45].copy_from_slice(admin.pubkey().as_ref());
        svm.set_account(pd, acc).unwrap();

        let mint_authority = Keypair::new();
        let mint = CreateMint::new(&mut svm, &admin)
            .authority(&mint_authority.pubkey())
            .decimals(6)
            .send()
            .unwrap();
        let treasury = CreateAssociatedTokenAccount::new(&mut svm, &admin, &mint)
            .owner(&admin.pubkey())
            .send()
            .unwrap();

        let mut h = H {
            svm,
            admin,
            mint_authority,
            mint,
            treasury,
        };
        h.warp_to(T0);
        h
    }

    /// `new()` plus initialize_config(fee 10%, min reputation deposit 2 USDC).
    pub fn initialized() -> Self {
        let mut h = Self::new();
        let ix = h.ix_initialize_config(
            &h.admin.pubkey(),
            &h.treasury,
            &h.mint,
            DEFAULT_FEE_BPS,
            DEFAULT_MIN_REP,
        );
        let admin = h.admin.insecure_clone();
        assert_ok(h.send(&[ix], &[&admin]));
        h
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    pub fn warp_to(&mut self, ts: i64) {
        let mut clock = self.svm.get_sysvar::<Clock>();
        clock.unix_timestamp = ts;
        self.svm.set_sysvar(&clock);
    }

    /// Sends one transaction; the first signer pays. Errors carry the logs.
    pub fn send(&mut self, ixs: &[Instruction], signers: &[&Keypair]) -> TxResult {
        let payer = signers[0].pubkey();
        let msg = Message::new_with_blockhash(ixs, Some(&payer), &self.svm.latest_blockhash());
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), signers).unwrap();
        let res = self.svm.send_transaction(tx);
        // A fresh blockhash lets tests resend identical transactions.
        self.svm.expire_blockhash();
        res.map(|_| ())
            .map_err(|e| format!("{:?}\n{}", e.err, e.meta.logs.join("\n")))
    }

    /// New wallet with SOL, an ATA and `usdc` base units of USDC.
    pub fn user(&mut self, usdc: u64) -> (Keypair, Pubkey) {
        let kp = Keypair::new();
        self.svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
        let token = CreateAssociatedTokenAccount::new(&mut self.svm, &kp, &self.mint)
            .owner(&kp.pubkey())
            .send()
            .unwrap();
        if usdc > 0 {
            self.mint_to(&token, usdc);
        }
        (kp, token)
    }

    pub fn mint_to(&mut self, token: &Pubkey, amount: u64) {
        let mint = self.mint;
        MintTo::new(&mut self.svm, &self.admin, &mint, token, amount)
            .owner(&self.mint_authority)
            .send()
            .unwrap();
    }

    /// A second mint, for wrong-mint tests.
    pub fn other_mint(&mut self) -> Pubkey {
        CreateMint::new(&mut self.svm, &self.admin)
            .authority(&self.mint_authority.pubkey())
            .decimals(6)
            .send()
            .unwrap()
    }

    pub fn token_account(&mut self, owner: &Pubkey, mint: &Pubkey) -> Pubkey {
        CreateAssociatedTokenAccount::new(&mut self.svm, &self.admin, mint)
            .owner(owner)
            .send()
            .unwrap()
    }

    pub fn balance(&self, token: &Pubkey) -> u64 {
        get_spl_account::<SplAccount>(&self.svm, token)
            .unwrap()
            .amount
    }

    pub fn lamports(&self, key: &Pubkey) -> u64 {
        self.svm.get_account(key).map(|a| a.lamports).unwrap_or(0)
    }

    pub fn exists(&self, key: &Pubkey) -> bool {
        self.svm
            .get_account(key)
            .map(|a| a.lamports > 0)
            .unwrap_or(false)
    }

    pub fn fetch<T: AccountDeserialize>(&self, key: &Pubkey) -> T {
        let acc = self
            .svm
            .get_account(key)
            .unwrap_or_else(|| panic!("account {key} not found"));
        T::try_deserialize(&mut acc.data.as_slice()).unwrap()
    }

    /// Writes a program-owned account directly (e.g. a UserProfile with history).
    pub fn put<T: AccountSerialize>(&mut self, key: &Pubkey, value: &T, space: usize) {
        let mut data = Vec::with_capacity(space);
        value.try_serialize(&mut data).unwrap();
        data.resize(space, 0);
        // Reuse an existing account as a template to avoid naming the Account type.
        let mut acc = self.svm.get_account(&self.admin.pubkey()).unwrap();
        acc.lamports = self.svm.minimum_balance_for_rent_exemption(space);
        acc.owner = pid();
        acc.executable = false;
        acc.data = data;
        self.svm.set_account(*key, acc).unwrap();
    }

    /// Gives `user` a reputation record.
    pub fn set_profile(&mut self, user: &Pubkey, attended: u32, no_shows: u32) {
        let key = profile_pda(user);
        let bump = Pubkey::find_program_address(&[showup::PROFILE_SEED, user.as_ref()], &pid()).1;
        let profile = UserProfile {
            user: *user,
            attended,
            no_shows,
            created_at: T0,
            bump,
        };
        self.put(&key, &profile, 8 + UserProfile::INIT_SPACE);
    }

    // ---------- Instruction builders ----------

    pub fn ix_initialize_config(
        &self,
        admin: &Pubkey,
        treasury: &Pubkey,
        treasury_mint: &Pubkey,
        fee_bps: u16,
        min_reputation_deposit: u64,
    ) -> Instruction {
        ix(
            showup::instruction::InitializeConfig {
                fee_bps,
                min_reputation_deposit,
            },
            showup::accounts::InitializeConfig {
                admin: *admin,
                config: config_pda(),
                treasury: *treasury,
                treasury_mint: *treasury_mint,
                program: pid(),
                program_data: program_data_pda(),
                system_program: system_program::ID,
            },
        )
    }

    pub fn ix_update_config(
        &self,
        admin: &Pubkey,
        new_treasury: Option<Pubkey>,
        fee_bps: Option<u16>,
        min_reputation_deposit: Option<u64>,
        new_admin: Option<Pubkey>,
    ) -> Instruction {
        ix(
            showup::instruction::UpdateConfig {
                fee_bps,
                min_reputation_deposit,
                new_admin,
            },
            showup::accounts::UpdateConfig {
                admin: *admin,
                config: config_pda(),
                new_treasury,
            },
        )
    }

    pub fn ix_set_host_verified(
        &self,
        admin: &Pubkey,
        host: &Pubkey,
        verified: bool,
    ) -> Instruction {
        ix(
            showup::instruction::SetHostVerified {
                host: *host,
                verified,
            },
            showup::accounts::SetHostVerified {
                admin: *admin,
                config: config_pda(),
                host_profile: host_pda(host),
                system_program: system_program::ID,
            },
        )
    }

    /// Admin verifies (or unverifies) a host.
    pub fn verify_host(&mut self, host: &Pubkey, verified: bool) {
        let admin = self.admin.insecure_clone();
        let ix = self.ix_set_host_verified(&admin.pubkey(), host, verified);
        assert_ok(self.send(&[ix], &[&admin]));
    }

    pub fn config(&self) -> Config {
        self.fetch(&config_pda())
    }

    // ---------- Events ----------

    /// Default schedule relative to now: cancel deadline +1 day, start +2 days,
    /// check-in closes 3 hours after start.
    pub fn default_args(&self, base_deposit: u64, capacity: u32) -> CreateEventArgs {
        let now = self.now();
        let start_ts = now + 2 * DAY;
        CreateEventArgs {
            base_deposit,
            capacity,
            start_ts,
            cancel_deadline: now + DAY,
            checkin_close_ts: start_ts + 3 * HOUR,
            scanner_key: Pubkey::default(),
        }
    }

    pub fn ix_create_event(
        &self,
        host: &Pubkey,
        event_id: u64,
        mint: &Pubkey,
        args: CreateEventArgs,
    ) -> Instruction {
        let event = event_pda(host, event_id);
        ix(
            showup::instruction::CreateEvent { event_id, args },
            showup::accounts::CreateEvent {
                host: *host,
                config: config_pda(),
                host_profile: host_pda(host),
                event,
                mint: *mint,
                vault: vault_pda(&event),
                token_program: token::ID,
                system_program: system_program::ID,
            },
        )
    }

    /// Creates an event with the default schedule and returns its PDA.
    pub fn create_event(
        &mut self,
        host: &Keypair,
        event_id: u64,
        base: u64,
        capacity: u32,
    ) -> Pubkey {
        let args = self.default_args(base, capacity);
        self.create_event_with(host, event_id, args)
    }

    pub fn create_event_with(
        &mut self,
        host: &Keypair,
        event_id: u64,
        args: CreateEventArgs,
    ) -> Pubkey {
        let mint = self.mint;
        let ix = self.ix_create_event(&host.pubkey(), event_id, &mint, args);
        assert_ok(self.send(&[ix], &[host]));
        event_pda(&host.pubkey(), event_id)
    }

    pub fn ix_set_scanner_key(
        &self,
        host: &Pubkey,
        event: &Pubkey,
        new_key: &Pubkey,
    ) -> Instruction {
        ix(
            showup::instruction::SetScannerKey { new_key: *new_key },
            showup::accounts::SetScannerKey {
                host: *host,
                event: *event,
            },
        )
    }

    pub fn event(&self, event: &Pubkey) -> Event {
        self.fetch(event)
    }

    // ---------- RSVPs and check-in ----------

    pub fn ix_register(
        &self,
        attendee: &Pubkey,
        event: &Pubkey,
        attendee_token: &Pubkey,
        ticket_pubkey: &Pubkey,
    ) -> Instruction {
        ix(
            showup::instruction::Register {
                ticket_pubkey: *ticket_pubkey,
            },
            showup::accounts::Register {
                attendee: *attendee,
                event: *event,
                mint: self.mint,
                vault: vault_pda(event),
                attendee_token: *attendee_token,
                profile: profile_pda(attendee),
                registration: reg_pda(event, attendee),
                token_program: token::ID,
                system_program: system_program::ID,
            },
        )
    }

    pub fn try_register(&mut self, attendee: &Keypair, token: &Pubkey, event: &Pubkey) -> TxResult {
        let ix = self.ix_register(&attendee.pubkey(), event, token, &Keypair::new().pubkey());
        self.send(&[ix], &[attendee])
    }

    /// Registers and returns the Registration PDA.
    pub fn register(&mut self, attendee: &Keypair, token: &Pubkey, event: &Pubkey) -> Pubkey {
        assert_ok(self.try_register(attendee, token, event));
        reg_pda(event, &attendee.pubkey())
    }

    /// New funded wallet, registered for `event`. Returns (wallet, token account).
    pub fn attendee(&mut self, event: &Pubkey) -> (Keypair, Pubkey) {
        let (kp, token) = self.user(100 * USDC);
        self.register(&kp, &token, event);
        (kp, token)
    }

    pub fn ix_update_ticket_key(
        &self,
        signer: &Pubkey,
        event: &Pubkey,
        registration: &Pubkey,
        new_key: &Pubkey,
    ) -> Instruction {
        ix(
            showup::instruction::UpdateTicketKey {
                new_ticket_pubkey: *new_key,
            },
            showup::accounts::UpdateTicketKey {
                attendee: *signer,
                event: *event,
                registration: *registration,
            },
        )
    }

    pub fn ix_check_in(&self, checker: &Pubkey, event: &Pubkey, attendee: &Pubkey) -> Instruction {
        ix(
            showup::instruction::CheckIn {},
            showup::accounts::CheckIn {
                checker: *checker,
                event: *event,
                registration: reg_pda(event, attendee),
            },
        )
    }

    pub fn try_check_in(
        &mut self,
        checker: &Keypair,
        event: &Pubkey,
        attendee: &Pubkey,
    ) -> TxResult {
        let ix = self.ix_check_in(&checker.pubkey(), event, attendee);
        self.send(&[ix], &[checker])
    }

    pub fn registration(&self, event: &Pubkey, attendee: &Pubkey) -> Registration {
        self.fetch(&reg_pda(event, attendee))
    }

    // ---------- Cancel, settle, close ----------

    pub fn ix_cancel_registration(
        &self,
        attendee: &Pubkey,
        event: &Pubkey,
        token: &Pubkey,
    ) -> Instruction {
        ix(
            showup::instruction::CancelRegistration {},
            showup::accounts::CancelRegistration {
                attendee: *attendee,
                event: *event,
                mint: self.mint,
                vault: vault_pda(event),
                attendee_token: *token,
                registration: reg_pda(event, attendee),
                token_program: token::ID,
            },
        )
    }

    pub fn try_cancel_registration(
        &mut self,
        attendee: &Keypair,
        event: &Pubkey,
        token: &Pubkey,
    ) -> TxResult {
        let ix = self.ix_cancel_registration(&attendee.pubkey(), event, token);
        self.send(&[ix], &[attendee])
    }

    pub fn ix_cancel_event(&self, host: &Pubkey, event: &Pubkey) -> Instruction {
        ix(
            showup::instruction::CancelEvent {},
            showup::accounts::CancelEvent {
                host: *host,
                event: *event,
            },
        )
    }

    pub fn try_cancel_event(&mut self, host: &Keypair, event: &Pubkey) -> TxResult {
        let ix = self.ix_cancel_event(&host.pubkey(), event);
        self.send(&[ix], &[host])
    }

    pub fn ix_finalize(&self, event: &Pubkey) -> Instruction {
        let treasury = self.config().treasury;
        ix(
            showup::instruction::Finalize {},
            showup::accounts::Finalize {
                event: *event,
                config: config_pda(),
                treasury,
                mint: self.mint,
                vault: vault_pda(event),
                token_program: token::ID,
            },
        )
    }

    /// Anyone (here: a fresh fee payer) finalizes.
    pub fn try_finalize(&mut self, event: &Pubkey) -> TxResult {
        let payer = self.payer();
        let ix = self.ix_finalize(event);
        self.send(&[ix], &[&payer])
    }

    pub fn ix_mark_no_show(
        &self,
        caller: &Pubkey,
        event: &Pubkey,
        attendee: &Pubkey,
    ) -> Instruction {
        ix(
            showup::instruction::MarkNoShow {},
            showup::accounts::MarkNoShow {
                caller: *caller,
                event: *event,
                registration: reg_pda(event, attendee),
                profile: profile_pda(attendee),
            },
        )
    }

    pub fn try_mark_no_show(
        &mut self,
        caller: &Keypair,
        event: &Pubkey,
        attendee: &Pubkey,
    ) -> TxResult {
        let ix = self.ix_mark_no_show(&caller.pubkey(), event, attendee);
        self.send(&[ix], &[caller])
    }

    pub fn ix_claim(&self, caller: &Pubkey, event: &Pubkey, attendee: &Pubkey) -> Instruction {
        ix(
            showup::instruction::Claim {},
            showup::accounts::Claim {
                caller: *caller,
                attendee: *attendee,
                event: *event,
                mint: self.mint,
                vault: vault_pda(event),
                attendee_token: ata(attendee, &self.mint),
                registration: reg_pda(event, attendee),
                profile: profile_pda(attendee),
                token_program: token::ID,
                associated_token_program: associated_token::ID,
                system_program: system_program::ID,
            },
        )
    }

    pub fn try_claim(&mut self, caller: &Keypair, event: &Pubkey, attendee: &Pubkey) -> TxResult {
        let ix = self.ix_claim(&caller.pubkey(), event, attendee);
        self.send(&[ix], &[caller])
    }

    pub fn ix_close_event(&self, event: &Pubkey, host: &Pubkey) -> Instruction {
        let treasury = self.config().treasury;
        ix(
            showup::instruction::CloseEvent {},
            showup::accounts::CloseEvent {
                host: *host,
                event: *event,
                config: config_pda(),
                treasury,
                mint: self.mint,
                vault: vault_pda(event),
                token_program: token::ID,
            },
        )
    }

    pub fn try_close_event(&mut self, event: &Pubkey) -> TxResult {
        let host = self.event(event).host;
        let payer = self.payer();
        let ix = self.ix_close_event(event, &host);
        self.send(&[ix], &[&payer])
    }

    /// close_event without reading the event first (for already-closed events).
    pub fn try_close_event_raw(&mut self, event: &Pubkey, host: &Pubkey) -> TxResult {
        let payer = self.payer();
        let ix = self.ix_close_event(event, host);
        self.send(&[ix], &[&payer])
    }

    /// A fresh wallet with SOL only, for permissionless calls.
    pub fn payer(&mut self) -> Keypair {
        let kp = Keypair::new();
        self.svm.airdrop(&kp.pubkey(), 1_000_000_000).unwrap();
        kp
    }

    /// Moves the clock past check-in close.
    pub fn warp_past_close(&mut self, event: &Pubkey) {
        let close = self.event(event).checkin_close_ts;
        self.warp_to(close + 1);
    }

    /// Finalize, claim for every attendee, mark every no-show, close.
    /// `attendees` lists every registered wallet. Returns the cranker used.
    pub fn settle_all(&mut self, event: &Pubkey, attendees: &[Pubkey]) -> Keypair {
        let cranker = self.payer();
        if self.event(event).status == EventStatus::Open {
            if self.now() <= self.event(event).checkin_close_ts {
                self.warp_past_close(event);
            }
            assert_ok(self.try_finalize(event));
        }
        let e = self.event(event);
        for a in attendees {
            let r = self.registration(event, a);
            let resolve_as_no_show = e.status == EventStatus::Finalized
                && e.attended_count > 0
                && r.status == RegStatus::Registered;
            if resolve_as_no_show {
                assert_ok(self.try_mark_no_show(&cranker, event, a));
            } else {
                assert_ok(self.try_claim(&cranker, event, a));
            }
        }
        assert_ok(self.try_close_event(event));
        cranker
    }

    /// Moves the clock to the start of the event.
    pub fn warp_to_start(&mut self, event: &Pubkey) {
        let start = self.event(event).start_ts;
        self.warp_to(start);
    }
}
