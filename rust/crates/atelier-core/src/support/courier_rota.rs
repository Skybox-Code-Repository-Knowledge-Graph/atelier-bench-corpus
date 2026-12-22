//! The runners on duty, as the counter display lists them.

use super::handover::Runner;

/// Runners in the order they are called.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CourierRota {
    runners: Vec<Runner>,
}

impl CourierRota {
    pub fn new(runners: Vec<Runner>) -> Self {
        Self { runners }
    }

    /// One line per runner.
    pub fn board(&self) -> Vec<String> {
        self.runners.iter().map(Runner::desk_label).collect()
    }
}
