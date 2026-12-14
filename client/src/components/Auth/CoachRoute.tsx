import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { hasRole } from '../../utils/userRoles';

interface CoachRouteProps {
  children: React.ReactNode;
}

/** 需登入且具 coach 角色（可同時為選手） */
const CoachRoute: React.FC<CoachRouteProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto" />
          <p className="mt-4 text-gray-600">載入中...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!hasRole(user, 'coach')) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default CoachRoute;
