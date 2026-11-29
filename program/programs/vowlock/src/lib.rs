use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("DhNj8eYUiNodZ8PJDMj5s2M8MBfCfwzPcpsSpaJhPMGJ");

pub const VOW_SEED: &[u8] = b"vow";
pub const MAX_TITLE_LEN: usize = 80;

/// Vowlock: lock SOL behind a promise. A referee you trust confirms you kept it
/// before the deadline and the SOL comes back to you. If the referee says you
/// failed, or the deadline passes without confirmation, the SOL goes to the
/// beneficiary you chose up front (a charity, a friend, a group fund).
#[program]
pub mod vowlock {
    use super::*;

    pub fn create_vow(
        ctx: Context<CreateVow>,
        vow_id: u64,
        title: String,
        amount: u64,
        deadline: i64,
    ) -> Result<()> {
        require!(!title.trim().is_empty(), VowError::EmptyTitle);
        require!(title.len() <= MAX_TITLE_LEN, VowError::TitleTooLong);
        require!(amount > 0, VowError::ZeroAmount);
        let now = Clock::get()?.unix_timestamp;
        require!(deadline > now, VowError::DeadlineInPast);

        let creator = ctx.accounts.creator.key();
        let referee = ctx.accounts.referee.key();
        let beneficiary = ctx.accounts.beneficiary.key();
        require_keys_neq!(referee, creator, VowError::RefereeIsCreator);
        require_keys_neq!(beneficiary, creator, VowError::BeneficiaryIsCreator);

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.creator.to_account_info(),
                    to: ctx.accounts.vow.to_account_info(),
                },
            ),
            amount,
        )?;

        let vow = &mut ctx.accounts.vow;
        vow.creator = creator;
        vow.referee = referee;
        vow.beneficiary = beneficiary;
        vow.vow_id = vow_id;
        vow.amount = amount;
        vow.created_at = now;
        vow.deadline = deadline;
        vow.resolved_at = 0;
        vow.status = VowStatus::Active;
        vow.bump = ctx.bumps.vow;
        vow.title = title;

        emit!(VowCreated {
            vow: vow.key(),
            creator,
            referee,
            beneficiary,
            amount,
            deadline,
        });
        Ok(())
    }

    /// Referee confirms the vow was kept (only before the deadline).
    /// Locked SOL returns to the creator.
    pub fn approve_vow(ctx: Context<RefereeDecision>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let vow = &ctx.accounts.vow;
        require!(vow.status == VowStatus::Active, VowError::NotActive);
        require!(now <= vow.deadline, VowError::DeadlinePassed);

        let amount = vow.amount;
        move_lamports(
            &ctx.accounts.vow.to_account_info(),
            &ctx.accounts.creator.to_account_info(),
            amount,
        )?;
        finish(&mut ctx.accounts.vow, VowStatus::Kept, now);
        Ok(())
    }

    /// Referee says the vow was broken. Locked SOL goes to the beneficiary.
    pub fn reject_vow(ctx: Context<RefereeDecision>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let vow = &ctx.accounts.vow;
        require!(vow.status == VowStatus::Active, VowError::NotActive);

        let amount = vow.amount;
        move_lamports(
            &ctx.accounts.vow.to_account_info(),
            &ctx.accounts.beneficiary.to_account_info(),
            amount,
        )?;
        finish(&mut ctx.accounts.vow, VowStatus::Broken, now);
        Ok(())
    }

    /// Anyone can settle a vow whose deadline passed without approval.
    /// Locked SOL goes to the beneficiary.
    pub fn settle_expired(ctx: Context<SettleExpired>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let vow = &ctx.accounts.vow;
        require!(vow.status == VowStatus::Active, VowError::NotActive);
        require!(now > vow.deadline, VowError::DeadlineNotReached);

        let amount = vow.amount;
        move_lamports(
            &ctx.accounts.vow.to_account_info(),
            &ctx.accounts.beneficiary.to_account_info(),
            amount,
        )?;
        finish(&mut ctx.accounts.vow, VowStatus::Expired, now);
        Ok(())
    }
}

fn move_lamports(from: &AccountInfo, to: &AccountInfo, amount: u64) -> Result<()> {
    // `from` is the program-owned vow PDA; it keeps its rent-exempt reserve
    // because only the locked `amount` (deposited on top of rent) is moved.
    **from.try_borrow_mut_lamports()? = from
        .lamports()
        .checked_sub(amount)
        .ok_or(VowError::MathOverflow)?;
    **to.try_borrow_mut_lamports()? = to
        .lamports()
        .checked_add(amount)
        .ok_or(VowError::MathOverflow)?;
    Ok(())
}

fn finish(vow: &mut Account<Vow>, status: VowStatus, now: i64) {
    vow.status = status;
    vow.resolved_at = now;
    emit!(VowResolved {
        vow: vow.key(),
        status: status as u8,
        amount: vow.amount,
    });
}

#[derive(Accounts)]
#[instruction(vow_id: u64)]
pub struct CreateVow<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    /// CHECK: any wallet can be a referee; stored only.
    pub referee: UncheckedAccount<'info>,
    /// CHECK: any wallet can receive the SOL if the vow fails; stored only.
    pub beneficiary: UncheckedAccount<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Vow::INIT_SPACE,
        seeds = [VOW_SEED, creator.key().as_ref(), &vow_id.to_le_bytes()],
        bump
    )]
    pub vow: Account<'info, Vow>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RefereeDecision<'info> {
    pub referee: Signer<'info>,
    /// CHECK: must equal vow.creator (enforced by has_one).
    #[account(mut)]
    pub creator: UncheckedAccount<'info>,
    /// CHECK: must equal vow.beneficiary (enforced by has_one).
    #[account(mut)]
    pub beneficiary: UncheckedAccount<'info>,
    #[account(
        mut,
        has_one = referee @ VowError::NotReferee,
        has_one = creator @ VowError::WrongCreator,
        has_one = beneficiary @ VowError::WrongBeneficiary,
        seeds = [VOW_SEED, vow.creator.as_ref(), &vow.vow_id.to_le_bytes()],
        bump = vow.bump
    )]
    pub vow: Account<'info, Vow>,
}

#[derive(Accounts)]
pub struct SettleExpired<'info> {
    pub caller: Signer<'info>,
    /// CHECK: must equal vow.beneficiary (enforced by has_one).
    #[account(mut)]
    pub beneficiary: UncheckedAccount<'info>,
    #[account(
        mut,
        has_one = beneficiary @ VowError::WrongBeneficiary,
        seeds = [VOW_SEED, vow.creator.as_ref(), &vow.vow_id.to_le_bytes()],
        bump = vow.bump
    )]
    pub vow: Account<'info, Vow>,
}

#[account]
#[derive(InitSpace)]
pub struct Vow {
    pub creator: Pubkey,
    pub referee: Pubkey,
    pub beneficiary: Pubkey,
    pub vow_id: u64,
    pub amount: u64,
    pub created_at: i64,
    pub deadline: i64,
    pub resolved_at: i64,
    pub status: VowStatus,
    pub bump: u8,
    #[max_len(MAX_TITLE_LEN)]
    pub title: String,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum VowStatus {
    Active,
    Kept,
    Broken,
    Expired,
}

#[event]
pub struct VowCreated {
    pub vow: Pubkey,
    pub creator: Pubkey,
    pub referee: Pubkey,
    pub beneficiary: Pubkey,
    pub amount: u64,
    pub deadline: i64,
}

#[event]
pub struct VowResolved {
    pub vow: Pubkey,
    pub status: u8,
    pub amount: u64,
}

#[error_code]
pub enum VowError {
    #[msg("Title cannot be empty")]
    EmptyTitle,
    #[msg("Title is too long (max 80 bytes)")]
    TitleTooLong,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Deadline must be in the future")]
    DeadlineInPast,
    #[msg("Referee cannot be the creator")]
    RefereeIsCreator,
    #[msg("Beneficiary cannot be the creator")]
    BeneficiaryIsCreator,
    #[msg("Vow is already resolved")]
    NotActive,
    #[msg("Deadline has passed; the vow can only be settled now")]
    DeadlinePassed,
    #[msg("Deadline has not been reached yet")]
    DeadlineNotReached,
    #[msg("Only the referee can do this")]
    NotReferee,
    #[msg("Creator account does not match the vow")]
    WrongCreator,
    #[msg("Beneficiary account does not match the vow")]
    WrongBeneficiary,
    #[msg("Math overflow")]
    MathOverflow,
}
