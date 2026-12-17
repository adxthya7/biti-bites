import { AnimatePresence } from "framer-motion";
import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { Skeleton } from "./components/ui";
import AiSearch from "./pages/AiSearch";
import { Forgot, Login, Reset, Signup } from "./pages/Auth";
import Cuisines from "./pages/Cuisines";
import Detail from "./pages/Detail";
import Explore from "./pages/Explore";
import Favourites from "./pages/Favourites";
import Home from "./pages/Home";
import Profile from "./pages/Profile";
import { About, NotFound, Privacy, Sources, Terms } from "./pages/Static";
import Cities from "./pages/Cities";

const Admin = lazy(() => import("./pages/Admin"));

export default function App() {
  const loc = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      <Navbar />
      <div id="main" className="flex-1">
        <AnimatePresence mode="wait">
          <Routes location={loc} key={loc.pathname}>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/top-rated" element={<Explore mode="top-rated" />} />
            <Route path="/cuisines" element={<Cuisines />} />
            <Route path="/cities" element={<Cities />} />
            <Route path="/sources" element={<Sources />} />
            <Route path="/restaurants/:id" element={<Detail />} />
            <Route path="/ai" element={<AiSearch />} />
            <Route path="/about" element={<About />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<Forgot />} />
            <Route path="/reset-password" element={<Reset />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/profile" element={<Profile />} />
              <Route path="/favourites" element={<Favourites />} />
            </Route>
            <Route element={<ProtectedRoute admin />}>
              <Route path="/admin" element={<Suspense fallback={<div className="container-x py-10"><Skeleton className="h-40" /></div>}><Admin /></Suspense>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AnimatePresence>
      </div>
      <Footer />
    </div>
  );
}
