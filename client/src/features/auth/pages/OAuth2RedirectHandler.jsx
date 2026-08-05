import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from 'lucide-react';
import { jwtDecode } from "jwt-decode";
import { getAdminLandingPath, hasAdminAreaAccess } from '@/features/internal-staff/admin/permissionAccess';
import {
    PROFILE_COMPLETION_PATH,
    requiresProfileCompletion
} from '@/features/auth/profileCompletion';
import {
    EMPLOYEE_LANDING_PATH,
    isFrontlineEmployeeRole
} from '@/features/auth/employeeLanding';

function OAuth2RedirectHandler() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        const handleOAuth2Callback = async () => {
            const searchParams = new URLSearchParams(
                location.hash?.startsWith('#') ? location.hash.substring(1) : location.search
            );
            const accessToken = searchParams.get("accessToken");
            const refreshToken = searchParams.get("refreshToken");
            const expiresInStr = searchParams.get("expiresIn");
            const error = searchParams.get("error");

            if (error) {
                navigate("/login", { state: { error: "Xác thực OAuth2 thất bại." }, replace: true });
                return;
            }

            if (accessToken && refreshToken) {
                try {
                    const decodedToken = jwtDecode(accessToken);
                    const role = decodedToken.role || "";
                    const email = decodedToken.sub || "";
                    if (!decodedToken.exp || decodedToken.exp * 1000 <= Date.now()
                        || !decodedToken.userId || !role || !email) {
                        throw new Error("Phiên đăng nhập không có đủ thông tin cần thiết");
                    }

                    const parsedExpiresIn = expiresInStr ? Number.parseInt(expiresInStr, 10) : 3600000;
                    const expiresIn = Number.isFinite(parsedExpiresIn) ? parsedExpiresIn : 3600000;
                    window.history.replaceState(null, "", window.location.pathname);
                    
                    const sessionData = {
                        accessToken,
                        refreshToken,
                        tokenType: "Bearer",
                        expiresIn,
                        role,
                        email,
                        accountId: decodedToken?.userId
                    };

                    const loadedProfile = await login(sessionData);

                    if (isFrontlineEmployeeRole(role)) {
                        navigate(EMPLOYEE_LANDING_PATH, { replace: true });
                    } else if (hasAdminAreaAccess(role, decodedToken.permissions || [])) {
                        navigate(getAdminLandingPath(role, decodedToken.permissions || []), { replace: true });
                    } else if (requiresProfileCompletion(role, loadedProfile)) {
                        navigate(PROFILE_COMPLETION_PATH, {
                            replace: true,
                            state: { profileCompletionRequired: true }
                        });
                    } else {
                        navigate("/", { replace: true });
                    }

                } catch {
                    navigate("/login", { state: { error: "Lỗi xử lý đăng nhập." }, replace: true });
                }
            } else {
                navigate("/login", { replace: true });
            }
        };

        handleOAuth2Callback();
    }, [location, login, navigate]);

    return (
        <main className="bg-zinc-950 text-white min-h-screen flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-10 h-10 animate-spin text-brand-orange" />
                <p className="text-zinc-400 font-medium tracking-widest text-sm uppercase">Đang xử lý đăng nhập...</p>
            </div>
        </main>
    );
}

export default OAuth2RedirectHandler;
