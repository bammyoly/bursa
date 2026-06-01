import React    from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import Home           from '../pages/Home';
import HowItWorks from '../pages/HowItWorks';
import Login          from '../pages/Login';
import CreateSchool   from '../pages/CreateSchool';
import Dashboard      from '../pages/Dashboard';
import ProtectedRoute from '../components/ProtectedRoute';

// ── Admin pages ───────────────────────────────────────────────────────────────
import AdminOverview  from '../pages/dashboard/admin/AdminOverview';
import Students       from '../pages/dashboard/admin/Students';
import Fees           from '../pages/dashboard/admin/Fees';
import PaymentLinks   from '../pages/dashboard/admin/PaymentLinks';
import Treasury       from '../pages/dashboard/admin/Treasury';

// ── Parent pages ──────────────────────────────────────────────────────────────
import MyFees         from '../pages/dashboard/parent/MyFees';
import History        from '../pages/dashboard/parent/History';

const RouterConfig = () => (
  <Routes>

    {/* ── Public ─────────────────────────────────────────────────────────── */}
    <Route path="/" element={<Home />} />
    <Route path="/howitworks" element={<HowItWorks />} />
    <Route path="/login" element={<Login />} />
    <Route path="/create-school" element={
      <ProtectedRoute><CreateSchool /></ProtectedRoute>
    } />

    {/* ── Dashboard (nested) ─────────────────────────────────────────────── */}
    {/*
      Dashboard acts as the layout guard.
      All child routes receive { role, schoolId, studentId, schoolContract }
      via useOutletContext(). Dashboard handles role-based redirects.
    */}
    <Route path="/dashboard" element={
      <ProtectedRoute><Dashboard /></ProtectedRoute>
    }>
      {/* Admin routes */}
      <Route path="overview"  element={<AdminOverview />} />
      <Route path="students"  element={<Students />} />
      <Route path="fees"      element={<Fees />} />
      <Route path="links"     element={<PaymentLinks />} />
      <Route path="treasury"  element={<Treasury />} />

      {/* Parent routes */}
      <Route path="my-fees"   element={<MyFees />} />
      <Route path="history"   element={<History />} />
    </Route>

    {/* ── Catch-all ──────────────────────────────────────────────────────── */}
    <Route path="*" element={<Navigate to="/" replace />} />

  </Routes>
);

export default RouterConfig;