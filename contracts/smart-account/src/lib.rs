#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env, Map, Symbol};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    Unauthorized = 3,
    UnknownDevice = 4,
    DeviceAlreadyExists = 5,
    InvalidLimit = 6,
    DailyLimitExceeded = 7,
    InvalidAmount = 8,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Owner,
    Devices,
    DailyLimit,
    SpentDay,
    SpentToday,
}

#[contract]
pub struct LifeKeySmartAccount;

#[contractimpl]
impl LifeKeySmartAccount {
    /// Initialize the smart account with the first authorized owner credential.
    pub fn initialize(env: Env, owner: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Owner) {
            return Err(Error::AlreadyInitialized);
        }
        owner.require_auth();

        env.storage().instance().set(&DataKey::Owner, &owner);
        let devices: Map<Address, bool> = Map::new(&env);
        env.storage().instance().set(&DataKey::Devices, &devices);
        env.storage().instance().set(&DataKey::DailyLimit, &0_i128);
        env.storage().instance().set(&DataKey::SpentToday, &0_i128);
        env.storage().instance().set(&DataKey::SpentDay, &0_u64);

        env.events()
            .publish((Symbol::new(&env, "initialized"),), owner);
        Ok(())
    }

    pub fn owner(env: Env) -> Result<Address, Error> {
        Self::read_owner(&env)
    }

    /// Rotate the owner credential after an authorized recovery procedure.
    pub fn rotate_owner(env: Env, new_owner: Address) -> Result<(), Error> {
        let owner = Self::read_owner(&env)?;
        owner.require_auth();

        env.storage().instance().set(&DataKey::Owner, &new_owner);
        env.events()
            .publish((Symbol::new(&env, "owner_rotated"),), new_owner);
        Ok(())
    }

    /// Authorize an additional device credential (for example, a new phone passkey).
    pub fn add_device(env: Env, device: Address, label: Symbol) -> Result<(), Error> {
        let owner = Self::read_owner(&env)?;
        owner.require_auth();

        let mut devices: Map<Address, bool> = Self::read_devices(&env);
        if devices.get(device.clone()).unwrap_or(false) {
            return Err(Error::DeviceAlreadyExists);
        }
        devices.set(device.clone(), true);
        env.storage().instance().set(&DataKey::Devices, &devices);

        env.events()
            .publish((Symbol::new(&env, "device_added"),), (device, label));
        Ok(())
    }

    /// Revoke a lost or retired device credential.
    pub fn revoke_device(env: Env, device: Address) -> Result<(), Error> {
        let owner = Self::read_owner(&env)?;
        owner.require_auth();

        let mut devices: Map<Address, bool> = Self::read_devices(&env);
        if !devices.get(device.clone()).unwrap_or(false) {
            return Err(Error::UnknownDevice);
        }
        devices.set(device.clone(), false);
        env.storage().instance().set(&DataKey::Devices, &devices);

        env.events()
            .publish((Symbol::new(&env, "device_revoked"),), device);
        Ok(())
    }

    pub fn is_authorized_device(env: Env, device: Address) -> bool {
        let owner = match Self::read_owner(&env) {
            Ok(owner) => owner,
            Err(_) => return false,
        };
        if device == owner {
            return true;
        }
        Self::read_devices(&env).get(device).unwrap_or(false)
    }

    /// Set a per-day spending limit in the asset's smallest unit. Zero means unlimited.
    pub fn set_daily_limit(env: Env, limit: i128) -> Result<(), Error> {
        let owner = Self::read_owner(&env)?;
        owner.require_auth();
        if limit < 0 {
            return Err(Error::InvalidLimit);
        }
        env.storage().instance().set(&DataKey::DailyLimit, &limit);
        env.events()
            .publish((Symbol::new(&env, "daily_limit_set"),), limit);
        Ok(())
    }

    pub fn daily_limit(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::DailyLimit)
            .unwrap_or(0)
    }

    /// Verify an authorized device and enforce the spending policy for a payment.
    /// The device must authorize this call, proving possession of its credential.
    pub fn authorize_payment(
        env: Env,
        device: Address,
        asset: Symbol,
        amount: i128,
    ) -> Result<bool, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let owner = Self::read_owner(&env)?;
        device.require_auth();

        let is_owner = device == owner;
        let is_device = Self::read_devices(&env).get(device.clone()).unwrap_or(false);
        if !is_owner && !is_device {
            return Err(Error::Unauthorized);
        }

        let limit = Self::daily_limit(env.clone());
        if limit > 0 {
            let today = env.ledger().timestamp() / 86_400;
            let spent_day: u64 = env
                .storage()
                .instance()
                .get(&DataKey::SpentDay)
                .unwrap_or(0);
            let mut spent: i128 = if spent_day == today {
                env.storage()
                    .instance()
                    .get(&DataKey::SpentToday)
                    .unwrap_or(0)
            } else {
                0
            };
            if spent.saturating_add(amount) > limit {
                return Err(Error::DailyLimitExceeded);
            }
            spent = spent.saturating_add(amount);
            env.storage().instance().set(&DataKey::SpentDay, &today);
            env.storage().instance().set(&DataKey::SpentToday, &spent);
        }

        env.events().publish(
            (Symbol::new(&env, "payment_authorized"),),
            (device, asset, amount),
        );
        Ok(true)
    }

    /// Reset the daily spending counter. Callable by the owner (for testing / new periods).
    pub fn reset_daily_spend(env: Env) -> Result<(), Error> {
        let owner = Self::read_owner(&env)?;
        owner.require_auth();
        env.storage().instance().set(&DataKey::SpentToday, &0_i128);
        env.storage().instance().set(&DataKey::SpentDay, &0_u64);
        Ok(())
    }

    fn read_owner(env: &Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(Error::NotInitialized)
    }

    fn read_devices(env: &Env) -> Map<Address, bool> {
        env.storage()
            .instance()
            .get(&DataKey::Devices)
            .unwrap_or_else(|| Map::new(env))
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::Env;

    fn setup() -> (Env, LifeKeySmartAccountClient<'static>, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let contract_id = env.register(LifeKeySmartAccount, ());
        let client = LifeKeySmartAccountClient::new(&env, &contract_id);
        let owner = Address::generate(&env);
        client.initialize(&owner);
        (env, client, owner)
    }

    #[test]
    fn initializes_once() {
        let (env, client, owner) = setup();
        assert_eq!(client.owner(), owner);
        assert!(client.is_authorized_device(&owner));
        assert_eq!(
            client.try_initialize(&owner),
            Err(Ok(Error::AlreadyInitialized))
        );
        let _ = env;
    }

    #[test]
    fn adds_and_revokes_devices() {
        let (env, client, _owner) = setup();
        let device = Address::generate(&env);
        let label = Symbol::new(&env, "phone");

        assert!(!client.is_authorized_device(&device));
        client.add_device(&device, &label);
        assert!(client.is_authorized_device(&device));
        assert_eq!(
            client.try_add_device(&device, &label),
            Err(Ok(Error::DeviceAlreadyExists))
        );

        client.revoke_device(&device);
        assert!(!client.is_authorized_device(&device));
        assert_eq!(
            client.try_revoke_device(&device),
            Err(Ok(Error::UnknownDevice))
        );
    }

    #[test]
    fn enforces_daily_spending_limit() {
        let (env, client, owner) = setup();
        let device = Address::generate(&env);
        client.add_device(&device, &Symbol::new(&env, "phone"));
        client.set_daily_limit(&500_i128);

        let asset = Symbol::new(&env, "XLM");
        assert!(client.authorize_payment(&device, &asset, &300_i128));
        assert_eq!(
            client.try_authorize_payment(&device, &asset, &250_i128),
            Err(Ok(Error::DailyLimitExceeded))
        );
        assert!(client.authorize_payment(&owner, &asset, &200_i128));
        assert_eq!(
            client.try_authorize_payment(&owner, &asset, &1_i128),
            Err(Ok(Error::DailyLimitExceeded))
        );

        client.reset_daily_spend();
        assert!(client.authorize_payment(&owner, &asset, &500_i128));
    }

    #[test]
    fn rejects_unknown_device_and_invalid_amount() {
        let (env, client, _owner) = setup();
        let stranger = Address::generate(&env);
        let asset = Symbol::new(&env, "XLM");

        assert_eq!(
            client.try_authorize_payment(&stranger, &asset, &10_i128),
            Err(Ok(Error::Unauthorized))
        );
        assert_eq!(
            client.try_authorize_payment(&stranger, &asset, &0_i128),
            Err(Ok(Error::InvalidAmount))
        );
        assert_eq!(
            client.try_set_daily_limit(&-1_i128),
            Err(Ok(Error::InvalidLimit))
        );
    }

    #[test]
    fn rotates_owner_credential() {
        let (env, client, _owner) = setup();
        let new_owner = Address::generate(&env);
        client.rotate_owner(&new_owner);
        assert_eq!(client.owner(), new_owner);
        assert!(client.is_authorized_device(&new_owner));
    }
}
