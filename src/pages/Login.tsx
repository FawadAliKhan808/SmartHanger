import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Mail, ArrowRight, Sparkles, Loader2, KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Login() {
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [step, setStep] = useState<'email' | 'otp'>('email');
    const [resendCooldown, setResendCooldown] = useState(0);
    const navigate = useNavigate();

    // Just in case user is already logged in, redirect them
    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
                navigate('/');
            }
        });
    }, [navigate]);

    // Cooldown timer effect
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        if (resendCooldown > 0) {
            timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [resendCooldown]);

    const handleSendOtp = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { error } = await supabase.auth.signInWithOtp({
                email,
            });

            if (error) throw error;
            setStep('otp');
            setResendCooldown(60); // Initialize a 60 second timeout for UX
        } catch (err: any) {
            setError(err.message || 'An error occurred while sending the code');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { error } = await supabase.auth.verifyOtp({
                email,
                token: otp,
                type: 'email'
            });

            if (error) throw error;

            // Navigate to dashboard immediately in the same tab
            navigate('/');
        } catch (err: any) {
            setError(err.message || 'Invalid or expired passcode');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col justify-center relative overflow-hidden bg-[#0f1115]">
            {/* Background Orbs */}
            <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-indigo-600/20 rounded-full blur-[100px]" />
            <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-purple-600/20 rounded-full blur-[100px]" />

            <div className="relative z-10 w-full max-w-md mx-auto px-4">
                {/* Brand */}
                <div className="text-center mb-10 text-white">
                    <div className="w-16 h-16 mx-auto bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 mb-6 relative group">
                        <div className="absolute inset-0 bg-white/20 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
                        <Sparkles className="w-8 h-8 text-white relative z-10" />
                    </div>
                    <h1 className="text-4xl font-bold tracking-tight mb-3">SmartHanger</h1>
                    <p className="text-gray-400 text-lg">Your digital wardrobe, AI styled.</p>
                </div>

                {/* Login Card */}
                <div className="glass-panel p-8 md:p-10 rounded-3xl relative overflow-hidden backdrop-blur-xl border-white/5 shadow-2xl">
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-80" />

                    <h2 className="text-2xl font-semibold text-white mb-6">Welcome back</h2>

                    {step === 'otp' ? (
                        <form onSubmit={handleVerifyOtp} className="space-y-6 flex flex-col">
                            <div className="text-center mb-6">
                                <h3 className="text-xl font-medium text-white mb-2">Check your email</h3>
                                <p className="text-gray-400 text-sm">
                                    We've sent a 6-digit code to <span className="text-white font-medium">{email}</span>.
                                </p>
                            </div>

                            <div className="space-y-2 relative">
                                <label htmlFor="otp" className="text-sm font-medium text-gray-400 ml-1">Secure Code</label>
                                <div className="relative">
                                    <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                    <input
                                        id="otp"
                                        type="text"
                                        required
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value)}
                                        placeholder="123456"
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-transparent transition-all tracking-widest text-center"
                                        maxLength={6}
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm text-center">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading || otp.length < 6}
                                className="w-full bg-indigo-600 text-white font-semibold rounded-2xl py-4 px-6 flex justify-center items-center hover:bg-indigo-700 active:scale-[0.98] transition-all disabled:opacity-70 disabled:active:scale-100 shadow-[0_0_20px_rgba(99,102,241,0.2)]"
                            >
                                {loading ? (
                                    <><Loader2 className="w-5 h-5 animate-spin mr-2" /> Verifying...</>
                                ) : (
                                    'Verify and Sign In'
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => handleSendOtp()}
                                disabled={resendCooldown > 0 || loading}
                                className={`text-sm transition-colors text-center w-full mt-4 bg-white/5 border border-white/10 rounded-xl py-3 font-medium active:scale-[0.98]
                                    ${resendCooldown > 0 ? 'text-gray-500 cursor-not-allowed opacity-70' : 'text-gray-300 hover:text-white hover:bg-white/10'}`}
                            >
                                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend Code'}
                            </button>

                            <button
                                type="button"
                                onClick={() => { setStep('email'); setOtp(''); setError(null); }}
                                className="text-sm text-gray-500 hover:text-white transition-colors text-center w-full mt-2"
                            >
                                Use a different email
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleSendOtp} className="space-y-6 flex flex-col">
                            <div className="space-y-2 relative">
                                <label htmlFor="email" className="text-sm font-medium text-gray-400 ml-1">Email address</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@example.com"
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-transparent transition-all"
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-white text-black font-semibold rounded-2xl py-4 px-6 flex justify-between items-center hover:bg-gray-100 active:scale-[0.98] transition-all disabled:opacity-70 disabled:active:scale-100 shadow-[0_0_20px_rgba(255,255,255,0.1)] group"
                            >
                                <span>{loading ? 'Sending code...' : 'Continue with Email'}</span>
                                {loading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                )}
                            </button>
                        </form>
                    )}
                </div>

                <p className="text-center text-sm text-gray-500 mt-8">
                    By signing in, you agree to our Terms of Service and Privacy Policy.
                </p>
            </div>
        </div>
    );
}
