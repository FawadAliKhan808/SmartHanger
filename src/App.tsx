import { BrowserRouter, Routes, Route, Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { Home, Upload as UploadIcon, Sparkles, LogOut } from 'lucide-react';
import { useState, useEffect } from 'react';
import { supabase } from './lib/supabase';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Upload from './pages/Upload';
import Stylist from './pages/Stylist';

// Auth Wrapper
const AuthRoute = () => {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

// Global Layout with Bottom Nav for Mobile and Side Nav for Desktop
const Layout = () => {
  const location = useLocation();
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const handleLogoutClick = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    await supabase.auth.signOut();
    setShowLogoutModal(false);
  };

  const cancelLogout = () => {
    setShowLogoutModal(false);
  };

  const navItems = [
    { name: 'Wardrobe', path: '/', icon: Home },
    { name: 'Upload', path: '/upload', icon: UploadIcon },
    { name: 'Stylist', path: '/stylist', icon: Sparkles },
  ];

  return (
    <div className="flex min-h-screen pb-20 md:pb-0 md:pl-20 lg:pl-64">
      {/* Desktop Sidebar */}
      <nav className="hidden md:flex flex-col fixed inset-y-0 left-0 w-20 lg:w-64 bg-black/40 border-r border-white/10 backdrop-blur-md z-50 transition-all">
        <div className="flex-1 py-8 px-4 space-y-4 flex flex-col items-center lg:items-stretch">
          <div className="mb-10 flex items-center justify-center lg:justify-start lg:px-4">
            <span className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center text-white font-bold text-xl">S</span>
            <span className="hidden lg:block ml-3 font-semibold text-xl tracking-tight">SmartHanger</span>
          </div>

          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center justify-center lg:justify-start p-3 rounded-xl transition-all group ${location.pathname === item.path
                ? 'bg-indigo-500/20 text-indigo-400'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
            >
              <item.icon className="w-6 h-6" />
              <span className="hidden lg:block ml-3 font-medium">{item.name}</span>
            </Link>
          ))}
        </div>
        <div className="p-4">
          <button
            onClick={handleLogoutClick}
            className="w-full flex items-center justify-center lg:justify-start p-3 text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"
          >
            <LogOut className="w-6 h-6" />
            <span className="hidden lg:block ml-3 font-medium">Logout</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 min-h-screen">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-4 left-4 right-4 z-[100]">
        <div className="bg-[#0f1115] shadow-2xl rounded-2xl p-2 flex justify-around items-center border border-white/20 backdrop-blur-3xl">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`relative flex flex-col items-center justify-center p-3 rounded-xl w-[4.5rem] transition-all ${location.pathname === item.path ? 'text-indigo-400' : 'text-gray-400 hover:text-white'
                }`}
            >
              {location.pathname === item.path && (
                <span className="absolute inset-0 bg-indigo-500/20 rounded-xl blur-sm" />
              )}
              <item.icon className="w-6 h-6 relative z-10" />
            </Link>
          ))}
          <button
            onClick={handleLogoutClick}
            className="flex flex-col items-center justify-center p-3 rounded-xl w-[4.5rem] text-red-500 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-6 h-6" />
          </button>
        </div>
      </nav>

      {/* Custom Logout Modal */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0f1115]/95 max-w-sm w-full rounded-3xl p-6 shadow-2xl border border-white/20 shadow-indigo-500/10 transform animate-in zoom-in-95 duration-200 backdrop-blur-xl">
            <h3 className="text-xl font-bold text-white mb-2 text-center">Ready to leave?</h3>
            <p className="text-gray-400 text-center mb-8">
              Are you sure you want to log out of your Wardrobe?
            </p>
            <div className="flex gap-3">
              <button
                onClick={cancelLogout}
                className="flex-1 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors border border-white/10"
              >
                Cancel
              </button>
              <button
                onClick={confirmLogout}
                className="flex-1 py-3 px-4 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 font-medium transition-colors border border-red-500/20"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Protected Routes */}
        <Route element={<AuthRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/upload" element={<Upload />} />
            <Route path="/stylist" element={<Stylist />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
