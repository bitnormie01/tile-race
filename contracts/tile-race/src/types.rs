use soroban_sdk::{Address, BytesN, contracterror, contractevent, contracttype};

/// Codes start at 101 so they cannot be confused with the Stellar Asset
/// Contract's own error codes, which surface through `approve_batch`.
#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Error {
    JobNotFound = 101,
    BatchNotFound = 102,
    /// Tile count outside 1..=64.
    BadTileCount = 103,
    /// Rate is not positive.
    BadRate = 104,
    /// `rate * tiles` does not fit in an i128.
    RateOverflow = 105,
    EmptyMask = 106,
    MaskOutOfRange = 107,
    /// The amount due is larger than the studio agreed to pay.
    PayExceedsMax = 108,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Job {
    pub studio: Address,
    pub provider: Address,
    pub token: Address,
    /// Price of one newly covered tile, in the token's smallest unit.
    pub rate: i128,
    pub tiles: u32,
    /// SHA-256 of the frame image the two parties agreed on.
    pub frame: BytesN<32>,
    pub revision: u32,
    /// Bit `i` is set once tile `i + 1` has been accepted and paid for.
    pub covered: u64,
    pub batches: u32,
    pub paid: i128,
    /// Ledger that created the job; used to find its events.
    pub created: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Batch {
    pub mask: u64,
    /// Commitment to the delivered tile contents.
    pub digest: BytesN<32>,
    pub approved: bool,
    /// Tiles this batch was first to cover, set on approval.
    pub new_mask: u64,
    pub paid: i128,
    pub submitted_ledger: u32,
    /// Zero until approved.
    pub approved_ledger: u32,
}

/// What approving a batch would do right now.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Quote {
    pub new_mask: u64,
    pub amount: i128,
}

#[contractevent]
pub struct JobCreated {
    #[topic]
    pub job: u64,
    pub studio: Address,
    pub provider: Address,
    pub token: Address,
    pub rate: i128,
    pub tiles: u32,
    pub frame: BytesN<32>,
    pub revision: u32,
}

#[contractevent]
pub struct BatchSubmitted {
    #[topic]
    pub job: u64,
    pub batch: u32,
    pub mask: u64,
    pub digest: BytesN<32>,
}

#[contractevent]
pub struct BatchApproved {
    #[topic]
    pub job: u64,
    pub batch: u32,
    pub new_mask: u64,
    pub amount: i128,
}
