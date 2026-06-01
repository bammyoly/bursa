import React from 'react';
import { Navigate } from 'react-router-dom';
import { usePrivy } from '@privy-io/react-auth';

/**
 * Wraps any route that requires authentication.
 * Usage in App.jsx:
 *
 *   <Route path="/dashboard" element={
 *     <ProtectedRoute>
 *       <Dashboard />
 *     </ProtectedRoute>
 *   } />
 */
const ProtectedRoute = ({ children }) => {
  const { ready, authenticated } = usePrivy();

  // Still initialising — show nothing rather than a flash of the wrong page
  if (!ready) {
    return (
      <div className="min-h-screen bg-[#121212] flex items-center justify-center">
        <span className="text-gray-500 text-sm animate-pulse">Loading...</span>
      </div>
    );
  }

  // Not logged in → send back to home
  if (!authenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;