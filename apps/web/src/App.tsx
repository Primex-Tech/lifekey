import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import AccessWallet from './pages/AccessWallet';
import Activity from './pages/Activity';
import CreateWallet from './pages/CreateWallet';
import DeviceAccess from './pages/DeviceAccess';
import Devices from './pages/Devices';
import Explore from './pages/Explore';
import Home from './pages/Home';
import Landing from './pages/Landing';
import MerchantCheckout from './pages/MerchantCheckout';
import Receive from './pages/Receive';
import Send from './pages/Send';
import Settings from './pages/Settings';
import TransactionDetails from './pages/TransactionDetails';
import { useWallet } from './state/WalletContext';

function RequireWallet({ children }: { children: ReactNode }) {
  const { wallet } = useWallet();
  if (!wallet) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function LandingRoute() {
  const { wallet } = useWallet();
  if (wallet) return <Navigate to="/home" replace />;
  return <Landing />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingRoute />} />
      <Route path="/create" element={<CreateWallet />} />
      <Route path="/access" element={<AccessWallet />} />
      <Route
        element={
          <RequireWallet>
            <Shell />
          </RequireWallet>
        }
      >
        <Route path="/home" element={<Home />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/send" element={<Send />} />
        <Route path="/receive" element={<Receive />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/devices" element={<Devices />} />
        <Route path="/device-access" element={<DeviceAccess />} />
        <Route path="/merchant" element={<MerchantCheckout />} />
        <Route path="/tx/:hash" element={<TransactionDetails />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
