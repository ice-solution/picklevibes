import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from './contexts/AuthContext';
import { BookingProvider } from './contexts/BookingContext';
import './i18n'; // 初始化 i18n
import './styles/globals.css'; // 引入全局樣式
import Navbar from './components/Layout/Navbar';
import Footer from './components/Layout/Footer';
import ScrollToTop from './components/Layout/ScrollToTop';
import Home from './pages/Home';
import About from './pages/About';
import FAQ from './pages/FAQ';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Pricing from './pages/Pricing';
import Booking from './pages/Booking';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import MyBookings from './pages/MyBookings';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import AdminV2 from './pages/AdminV2';
import StoreAdmin from './pages/StoreAdmin';
import PaymentResult from './pages/PaymentResult';
import Recharge from './pages/Recharge';
import RechargeSuccess from './pages/RechargeSuccess';
import Balance from './pages/Balance';
import MyRedeemPocket from './pages/MyRedeemPocket';
import Maintenance from './pages/Maintenance';
import Activities from './pages/Activities';
import ActivityDetail from './pages/ActivityDetail';
import ActivityRegister from './pages/ActivityRegister';
import MyActivities from './pages/MyActivities';
import CoachCourses from './pages/CoachCourses';
import CoachCalendar from './pages/CoachCalendar';
import CoachRoute from './components/Auth/CoachRoute';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderHistory from './pages/OrderHistory';
import Vlog from './pages/Vlog';
import GameJoin from './pages/GameJoin';
import PublicApplicationForm from './pages/PublicApplicationForm';
import PublicPaymentLink from './pages/PublicPaymentLink';
import PublicPaymentLinkSuccess from './pages/PublicPaymentLinkSuccess';
import Courts from './pages/Courts';
import Vips from './pages/Vips';
import FoodOrder from './pages/FoodOrder';
import StoreLanding from './pages/StoreLanding';
import TeamBuilding from './pages/TeamBuilding';
import NotFound from './pages/NotFound';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import MaintenanceCheck from './components/Auth/MaintenanceCheck';
import { ShopConfigProvider, useShopConfig } from './contexts/ShopConfigContext';
import ShopDisabled from './pages/ShopDisabled';

/** 後台全螢幕殼（僅 admin-v2）：隱藏 footer、鎖外層 document scroll */
function isFullscreenAdminPath(pathname: string): boolean {
  return pathname === '/admin-v2' || pathname.startsWith('/admin-v2/');
}

function AppLayout() {
  const { pathname } = useLocation();
  const fullscreenAdmin = isFullscreenAdminPath(pathname);

  return (
    <div
      className={
        fullscreenAdmin
          ? 'h-dvh max-h-dvh overflow-hidden bg-gray-50 flex flex-col'
          : 'min-h-screen bg-gray-50'
      }
    >
      <ScrollToTop />
      <Navbar />
      <main className={fullscreenAdmin ? 'flex-1 min-h-0 overflow-hidden' : undefined}>
        <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/courts" element={<Courts />} />
                <Route path="/vips" element={<Vips />} />
                <Route path="/vlog/:id" element={<Vlog />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/stores/:slug" element={<StoreLanding />} />
                <Route path="/team-building" element={<TeamBuilding />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route 
                  path="/pricing" 
                  element={
                    <ProtectedRoute>
                      <Pricing />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/booking" 
                  element={
                    <ProtectedRoute>
                      <Booking />
                    </ProtectedRoute>
                  } 
                />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password/:token" element={<ResetPassword />} />
                <Route 
                  path="/dashboard" 
                  element={<Navigate to="/my-bookings" replace />}
                />
                <Route 
                  path="/my-bookings" 
                  element={
                    <ProtectedRoute>
                      <MyBookings />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/food-order"
                  element={<FoodOrder />}
                />
                <Route 
                  path="/profile" 
                  element={
                    <ProtectedRoute>
                      <Profile />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/game/join/:sessionId"
                  element={
                    <ProtectedRoute>
                      <GameJoin />
                    </ProtectedRoute>
                  }
                />
                <Route 
                  path="/admin" 
                  element={
                    <ProtectedRoute>
                      <Admin />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/admin-v2"
                  element={
                    <ProtectedRoute>
                      <AdminV2 />
                    </ProtectedRoute>
                  }
                />
                <Route path="/store/:storeSlug/admin" element={<StoreAdmin />} />
                <Route path="/payment-result" element={<PaymentResult />} />
                <Route 
                  path="/recharge" 
                  element={
                    <ProtectedRoute>
                      <Recharge />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/recharge-success" 
                  element={
                    <ProtectedRoute>
                      <RechargeSuccess />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/balance" 
                  element={
                    <ProtectedRoute>
                      <Balance />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/my-redeem"
                  element={
                    <ProtectedRoute>
                      <MyRedeemPocket />
                    </ProtectedRoute>
                  }
                />
                <Route path="/maintenance" element={<Maintenance />} />
                <Route
                  path="/coach-calendar"
                  element={
                    <CoachRoute>
                      <CoachCalendar />
                    </CoachRoute>
                  }
                />
                <Route
                  path="/coach-courses"
                  element={
                    <CoachRoute>
                      <CoachCourses />
                    </CoachRoute>
                  }
                />
                <Route path="/activities" element={<Activities />} />
                <Route path="/activities/:id" element={<ActivityDetail />} />
                <Route 
                  path="/activities/:id/register" 
                  element={
                    <ProtectedRoute>
                      <ActivityRegister />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/my-activities" 
                  element={
                    <ProtectedRoute>
                      <MyActivities />
                    </ProtectedRoute>
                  } 
                />
                <Route path="/shop" element={<ShopOrDisabled />} />
                <Route path="/shop/:id" element={<ProductDetailOrDisabled />} />
                <Route 
                  path="/cart" 
                  element={<ProtectedRoute><CartOrDisabled /></ProtectedRoute>} 
                />
                <Route 
                  path="/checkout" 
                  element={<ProtectedRoute><CheckoutOrDisabled /></ProtectedRoute>} 
                />
                <Route 
                  path="/orders" 
                  element={
                    <ProtectedRoute>
                      <OrderHistory />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/orders/pos/:id" 
                  element={
                    <ProtectedRoute>
                      <OrderHistory />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/orders/:id" 
                  element={
                    <ProtectedRoute>
                      <OrderHistory />
                    </ProtectedRoute>
                  } 
                />
                {/* 收款連結公開頁（須在 /:slug 之前） */}
                <Route path="/pay/:code/success" element={<PublicPaymentLinkSuccess />} />
                <Route path="/pay/:code" element={<PublicPaymentLink />} />
                {/* 申請表公開頁：/:slug（須放在固定路由之後、catch-all 之前） */}
                <Route path="/:slug" element={<PublicApplicationForm />} />
                <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!fullscreenAdmin && <Footer />}
    </div>
  );
}

function App() {
  return (
    <HelmetProvider>
      <AuthProvider>
        <ShopConfigProvider>
        <BookingProvider>
          <Router>
            <MaintenanceCheck>
              <AppLayout />
            </MaintenanceCheck>
          </Router>
        </BookingProvider>
        </ShopConfigProvider>
      </AuthProvider>
    </HelmetProvider>
  );
}

// 依購物功能開關顯示商店或暫停頁（須在 ShopConfigProvider 內使用）
function ShopOrDisabled() {
  const { shopEnabled, loading } = useShopConfig();
  if (loading) return null;
  return shopEnabled ? <Shop /> : <ShopDisabled />;
}
function ProductDetailOrDisabled() {
  const { shopEnabled, loading } = useShopConfig();
  if (loading) return null;
  return shopEnabled ? <ProductDetail /> : <ShopDisabled />;
}
function CartOrDisabled() {
  const { shopEnabled, loading } = useShopConfig();
  if (loading) return null;
  return shopEnabled ? <Cart /> : <ShopDisabled />;
}
function CheckoutOrDisabled() {
  const { shopEnabled, loading } = useShopConfig();
  if (loading) return null;
  return shopEnabled ? <Checkout /> : <ShopDisabled />;
}

export default App;