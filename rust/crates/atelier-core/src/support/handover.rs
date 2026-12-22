//! Handing a device over the counter: one party gives, another takes, and a
//! courier does both.

/// Anyone who takes part in handing a device over.
pub trait Party {
    /// The name on the party's badge.
    fn badge(&self) -> String;
}

/// Hands a device to someone else.
pub trait Giver: Party {
    fn give(&self, device: &str) -> String {
        format!("{} gives {device}", self.badge())
    }
}

/// Receives a device from someone else.
pub trait Taker: Party {
    fn take(&self, device: &str) -> String {
        format!("{} takes {device}", self.badge())
    }
}

/// Reaches [`Party`] by two paths, one through each supertrait. A type
/// implements `Party` once, so `badge` below is one method and not two.
pub trait Courier: Giver + Taker {
    /// Takes the device, then gives it.
    fn carry(&self, device: &str) -> [String; 2] {
        [self.take(device), self.give(device)]
    }

    /// The badge as printed on a delivery slip.
    fn tag(&self) -> String {
        format!("[{}]", self.badge())
    }
}

/// Carries devices between the counter and a desk at the bench.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Runner {
    pub name: String,
    pub desk: u8,
}

impl Runner {
    pub fn new(name: impl Into<String>, desk: u8) -> Self {
        Self {
            name: name.into(),
            desk,
        }
    }

    /// Where the runner waits between two errands.
    pub fn desk_label(&self) -> String {
        format!("{} at desk {}", self.name, self.desk)
    }
}

impl Party for Runner {
    fn badge(&self) -> String {
        format!("runner {}", self.name)
    }
}

impl Giver for Runner {}

impl Taker for Runner {}

impl Courier for Runner {}
