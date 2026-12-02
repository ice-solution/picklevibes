import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { getPostAuthRedirectPath } from '../utils/authRedirect';
import PickCourtAuthLayout from '../layouts/PickCourtAuthLayout';
import GoogleSignInButton from '../components/Auth/GoogleSignInButton';
import type { User } from '../contexts/AuthContext';

const Register: React.FC = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
  });
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [confirmAge, setConfirmAge] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [isLoading, setIsLoading] = useState(false);

  const { register, loginWithGoogle, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = (location.state as { from?: Location } | null)?.from;

  const finishAuth = (loggedInUser: User) => {
    const path = getPostAuthRedirectPath(redirectFrom, loggedInUser);
    navigate(path, {
      replace: true,
      state:
        loggedInUser.needsPhone && redirectFrom
          ? { from: redirectFrom }
          : undefined,
    });
  };

  useEffect(() => {
    if (!authLoading && user) {
      finishAuth(user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: '',
      }));
    }
  };

  const validateForm = () => {
    const newErrors: { [key: string]: string } = {};

    if (!formData.name.trim()) {
      newErrors.name = '姓名為必填項目';
    } else if (formData.name.trim().length < 2) {
      newErrors.name = '姓名至少需要2個字符';
    }

    if (!formData.email.trim()) {
      newErrors.email = '電子郵件為必填項目';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = '請輸入有效的電子郵件地址';
    }

    if (!formData.password.trim()) {
      newErrors.password = '密碼為必填項目';
    } else if (formData.password.length < 8) {
      newErrors.password = '密碼至少需要8個字符';
    } else if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]/.test(formData.password)) {
      newErrors.password = '密碼必須包含至少一個字母和一個數字';
    }

    if (!formData.confirmPassword.trim()) {
      newErrors.confirmPassword = '確認密碼為必填項目';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = '密碼不匹配';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = '電話號碼為必填項目';
    } else if (!/^[0-9]+$/.test(formData.phone)) {
      newErrors.phone = '電話號碼只能包含數字';
    }

    if (!agreeTerms) {
      newErrors.terms = '請閱讀並同意服務條款與隱私權政策';
    }
    if (!confirmAge) {
      newErrors.age = '請確認您已滿 18 歲，或已獲父母／法定監護人同意';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      const loggedInUser = await register({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phone: formData.phone.trim(),
        directMarketingOptIn: marketingOptIn,
      });
      finishAuth(loggedInUser);
    } catch (error: any) {
      setErrors({ general: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogle = async (credential: string) => {
    setIsLoading(true);
    setErrors({});
    try {
      const loggedInUser = await loginWithGoogle(credential);
      finishAuth(loggedInUser);
    } catch (error: unknown) {
      const err = error as { message?: string };
      setErrors({ general: err.message || 'Google 登入失敗' });
    } finally {
      setIsLoading(false);
    }
  };

  const fieldFocus = 'focus:ring-pickcourt-gold focus:border-pickcourt-gold';

  return (
    <PickCourtAuthLayout
      title="加入 PickCourt"
      subtitle="建立帳戶後即可訂場同管理兌換券"
      brandLine="全聯盟通用帳戶 ・ 訂場／活動／積分一處管理"
      secondaryAction={
        <Link
          to="/login"
          state={redirectFrom ? { from: redirectFrom } : undefined}
          className="flex items-center justify-center w-full rounded-xl border-2 border-pickcourt-navy/15 bg-white px-5 py-3.5 text-sm font-semibold text-pickcourt-navy hover:border-pickcourt-gold hover:bg-pickcourt-gold/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold focus-visible:ring-offset-2"
        >
          已有帳戶？登入 →
        </Link>
      }
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          {errors.general && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-800">{errors.general}</p>
            </div>
          )}

          <div>
            <p className="text-sm font-medium text-pickcourt-navy mb-2">快速註冊</p>
            <GoogleSignInButton
              onCredential={handleGoogle}
              text="signup_with"
              disabled={isLoading}
            />
          </div>
          <div className="relative py-0.5">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-2 text-slate-500">或用電郵註冊</span>
            </div>
          </div>

          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700">
              姓名
            </label>
            <div className="mt-1">
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={formData.name}
                onChange={handleChange}
                className={`input-field ${errors.name ? 'border-red-500 focus:ring-red-500' : fieldFocus}`}
                placeholder="請輸入您的姓名"
              />
              {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              電子郵件地址
            </label>
            <div className="mt-1">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                className={`input-field ${errors.email ? 'border-red-500 focus:ring-red-500' : fieldFocus}`}
                placeholder="請輸入您的電子郵件"
              />
              {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
              電話號碼
            </label>
            <div className="mt-1">
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={formData.phone}
                onChange={handleChange}
                className={`input-field ${errors.phone ? 'border-red-500 focus:ring-red-500' : fieldFocus}`}
                placeholder="請輸入您的電話號碼"
              />
              {errors.phone && <p className="mt-1 text-sm text-red-600">{errors.phone}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              密碼
            </label>
            <div className="mt-1 relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                className={`input-field pr-10 ${errors.password ? 'border-red-500 focus:ring-red-500' : fieldFocus}`}
                placeholder="請輸入您的密碼"
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-3 flex items-center"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeSlashIcon className="h-5 w-5 text-gray-400" />
                ) : (
                  <EyeIcon className="h-5 w-5 text-gray-400" />
                )}
              </button>
              {errors.password && <p className="mt-1 text-sm text-red-600">{errors.password}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700">
              確認密碼
            </label>
            <div className="mt-1 relative">
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                className={`input-field pr-10 ${
                  errors.confirmPassword ? 'border-red-500 focus:ring-red-500' : fieldFocus
                }`}
                placeholder="請再次輸入您的密碼"
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-3 flex items-center"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? (
                  <EyeSlashIcon className="h-5 w-5 text-gray-400" />
                ) : (
                  <EyeIcon className="h-5 w-5 text-gray-400" />
                )}
              </button>
              {errors.confirmPassword && (
                <p className="mt-1 text-sm text-red-600">{errors.confirmPassword}</p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-start">
              <div className="flex items-center h-5">
                <input
                  id="terms"
                  name="terms"
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => {
                    setAgreeTerms(e.target.checked);
                    if (errors.terms) setErrors((prev) => ({ ...prev, terms: '' }));
                  }}
                  className="h-4 w-4 text-pickcourt-navy focus:ring-pickcourt-gold border-gray-300 rounded"
                />
              </div>
              <div className="ml-3 text-sm">
                <label htmlFor="terms" className="text-slate-700">
                  我已閱讀並同意{' '}
                  <Link to="/terms" className="text-pickcourt-navy underline underline-offset-2 hover:text-pickcourt-gold">
                    服務條款
                  </Link>
                  、
                  <Link to="/privacy" className="text-pickcourt-navy underline underline-offset-2 hover:text-pickcourt-gold">
                    隱私權政策
                  </Link>
                  及
                  <Link to="/refund" className="text-pickcourt-navy underline underline-offset-2 hover:text-pickcourt-gold">
                    退款政策
                  </Link>
                </label>
                {errors.terms && <p className="mt-1 text-sm text-red-600">{errors.terms}</p>}
              </div>
            </div>

            <div className="flex items-start">
              <div className="flex items-center h-5">
                <input
                  id="confirmAge"
                  name="confirmAge"
                  type="checkbox"
                  checked={confirmAge}
                  onChange={(e) => {
                    setConfirmAge(e.target.checked);
                    if (errors.age) setErrors((prev) => ({ ...prev, age: '' }));
                  }}
                  className="h-4 w-4 text-pickcourt-navy focus:ring-pickcourt-gold border-gray-300 rounded"
                />
              </div>
              <div className="ml-3 text-sm">
                <label htmlFor="confirmAge" className="text-slate-700">
                  我確認已滿 18 歲；如未滿 18 歲，已獲得父母或法定監護人同意使用本服務
                </label>
                {errors.age && <p className="mt-1 text-sm text-red-600">{errors.age}</p>}
              </div>
            </div>

            <div className="flex items-start">
              <div className="flex items-center h-5">
                <input
                  id="marketing"
                  name="marketing"
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="h-4 w-4 text-pickcourt-navy focus:ring-pickcourt-gold border-gray-300 rounded"
                />
              </div>
              <div className="ml-3 text-sm">
                <label htmlFor="marketing" className="text-slate-700">
                  （可選）我同意接收 PickCourt 活動、優惠等直接促銷通訊；可隨時取消
                </label>
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className={`w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold transition-colors duration-200 ${
                isLoading
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-pickcourt-gold text-pickcourt-navy-dark hover:bg-pickcourt-gold-light focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-pickcourt-gold'
              }`}
            >
              {isLoading ? '註冊中...' : '創建帳戶'}
            </button>
          </div>
        </form>
      </motion.div>
    </PickCourtAuthLayout>
  );
};

export default Register;
