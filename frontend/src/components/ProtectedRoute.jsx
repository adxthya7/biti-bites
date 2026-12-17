import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Skeleton } from "./ui";

export default function ProtectedRoute({ admin }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="container-x py-10"><Skeleton className="h-40" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (admin && user.role !== "admin") return <Navigate to="/" replace />;
  return <Outlet />;
}
