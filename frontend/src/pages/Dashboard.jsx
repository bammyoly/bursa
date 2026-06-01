import React         from 'react';
import { usePrivy }  from '@privy-io/react-auth';
import {
  useNavigate,
  Outlet,
  Navigate,
  useLocation,
} from 'react-router-dom';

import useSchoolRole from '../hooks/useSchoolRole';
import RoleSetup     from './dashboard/RoleSetup';

/**
 * Dashboard — layout guard + Outlet context provider.
 *
 * Responsibilities:
 *  1. Gate access: redirect unknown users to RoleSetup.
 *  2. Once role is confirmed, render <Outlet /> and pass shared
 *     data (schoolContract, schoolId, etc.) via Outlet context.
 *  3. Redirect /dashboard index to the correct landing page per role.
 *
 * Child pages read shared data with:
 *   import { useOutletContext } from 'react-router-dom';
 *   const { schoolContract, schoolId, role } = useOutletContext();
 */
const Dashboard = () => {
  const { logout }   = usePrivy();
  const navigate     = useNavigate();
  const location     = useLocation();

  const {
    role,
    schoolId,
    studentId,
    schoolContract,
    error,
    verifying,
    verify,
    clear,
  } = useSchoolRole();

  const handleLogout = async () => {
    clear();
    await logout();
    navigate('/');
  };

  // ── Loading ──────────────────────────────────────────────────────────────
  if (role === 'loading') {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#080810]
                      flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-7 h-7 animate-spin text-purple-400"
            fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10"
              stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-gray-500 text-sm">Connecting to wallet...</span>
        </div>
      </div>
    );
  }

  // ── Not verified — show role setup ────────────────────────────────────────
  if (role === 'unknown') {
    return (
      <RoleSetup
        verify={verify}
        verifying={verifying}
        error={error}
      />
    );
  }

  // ── Index redirect — send to role's default page ──────────────────────────
  // Fires when the user lands on exactly /dashboard with no sub-path.
  if (location.pathname === '/dashboard' || location.pathname === '/dashboard/') {
    if (role === 'admin')  return <Navigate to="/dashboard/overview"  replace />;
    if (role === 'parent') return <Navigate to="/dashboard/my-fees"   replace />;
  }

  // ── Guard child routes by role ────────────────────────────────────────────
  // Admin-only paths accessed by a parent (or vice-versa) redirect to their home.
  const adminPaths  = ['/dashboard/overview', '/dashboard/students',
                       '/dashboard/fees',     '/dashboard/links',
                       '/dashboard/treasury'];
  const parentPaths = ['/dashboard/my-fees', '/dashboard/history'];

  if (role === 'parent' && adminPaths.some(p => location.pathname.startsWith(p))) {
    return <Navigate to="/dashboard/my-fees" replace />;
  }
  if (role === 'admin' && parentPaths.some(p => location.pathname.startsWith(p))) {
    return <Navigate to="/dashboard/overview" replace />;
  }

  // ── Render child route with shared context ────────────────────────────────
  return (
    <Outlet
      context={{
        role,
        schoolId,
        studentId,
        schoolContract,
        onLogout: handleLogout,
      }}
    />
  );
};

export default Dashboard;