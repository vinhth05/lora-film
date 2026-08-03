package com.project.authservice.security;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Code-owned permission catalog. Business permissions are deployed with the
 * application; administrators compose roles from this catalog instead of
 * inventing privileged permission codes at runtime.
 */
public final class SystemPermissionCatalog {

    public enum RiskLevel {
        LOW,
        MEDIUM,
        HIGH,
        CRITICAL
    }

    public record Definition(
            String code,
            String name,
            String module,
            String description,
            RiskLevel riskLevel) {
    }

    private static final List<Definition> DEFINITIONS = List.of(
            permission("AUTH_LOGIN", "Login to system", "Authentication", RiskLevel.LOW),
            permission("AUTH_LOGOUT", "Logout of system", "Authentication", RiskLevel.LOW),
            permission("AUTH_REFRESH_TOKEN", "Refresh access token", "Authentication", RiskLevel.LOW),
            permission("AUTH_CHANGE_PASSWORD", "Change own password", "Authentication", RiskLevel.MEDIUM),
            permission("AUTH_FORGOT_PASSWORD", "Request password recovery", "Authentication", RiskLevel.MEDIUM),
            permission("AUTH_RESET_PASSWORD", "Reset password", "Authentication", RiskLevel.HIGH),
            permission("AUTH_VIEW_PROFILE", "View own profile", "Authentication", RiskLevel.LOW),
            permission("AUTH_UPDATE_PROFILE", "Update own profile", "Authentication", RiskLevel.MEDIUM),

            permission("CUSTOMER_VIEW", "View customers", "Customer Management", RiskLevel.MEDIUM),
            permission("CUSTOMER_CREATE", "Create customers", "Customer Management", RiskLevel.MEDIUM),
            permission("CUSTOMER_UPDATE", "Update customers", "Customer Management", RiskLevel.HIGH),
            permission("CUSTOMER_DELETE", "Delete customers", "Customer Management", RiskLevel.CRITICAL),

            permission("EMPLOYEE_VIEW", "View employees", "Employee Management", RiskLevel.MEDIUM),
            permission("EMPLOYEE_CREATE", "Create employees", "Employee Management", RiskLevel.HIGH),
            permission("EMPLOYEE_UPDATE", "Update employees", "Employee Management", RiskLevel.HIGH),
            permission("EMPLOYEE_DELETE", "Delete employees", "Employee Management", RiskLevel.CRITICAL),
            permission("EMPLOYEE_ASSIGN_POSITION", "Assign employee positions", "Employee Management", RiskLevel.HIGH),

            permission("DEPARTMENT_VIEW", "View departments", "Department Management", RiskLevel.LOW),
            permission("DEPARTMENT_CREATE", "Create departments", "Department Management", RiskLevel.MEDIUM),
            permission("DEPARTMENT_UPDATE", "Update departments", "Department Management", RiskLevel.MEDIUM),
            permission("DEPARTMENT_DELETE", "Delete departments", "Department Management", RiskLevel.HIGH),

            permission("POSITION_VIEW", "View positions", "Position Management", RiskLevel.LOW),
            permission("POSITION_CREATE", "Create positions", "Position Management", RiskLevel.MEDIUM),
            permission("POSITION_UPDATE", "Update positions", "Position Management", RiskLevel.MEDIUM),
            permission("POSITION_DELETE", "Delete positions", "Position Management", RiskLevel.HIGH),

            permission("PAYROLL_VIEW", "View payroll", "Payroll Management", RiskLevel.HIGH),
            permission("PAYROLL_CREATE", "Create payroll", "Payroll Management", RiskLevel.HIGH),
            permission("PAYROLL_UPDATE", "Update payroll", "Payroll Management", RiskLevel.HIGH),
            permission("PAYROLL_DELETE", "Delete payroll", "Payroll Management", RiskLevel.CRITICAL),
            permission("PAYROLL_APPROVE", "Approve payroll", "Payroll Management", RiskLevel.CRITICAL),

            permission("DASHBOARD_VIEW", "View operations dashboard", "Dashboard", RiskLevel.LOW),
            permission("PERM_VIEW_FINANCE", "View financial analytics", "Analytics", RiskLevel.HIGH),
            permission("ANALYTICS_MANAGE", "Manage analytics calculations", "Analytics", RiskLevel.HIGH),
            permission("ANALYTICS_REBUILD", "Rebuild analytics data", "Analytics", RiskLevel.CRITICAL),
            permission("USER_AUDIT_VIEW", "View user business audit logs", "Audit & Compliance", RiskLevel.HIGH),
            permission("AUTH_AUDIT_VIEW", "View authentication audit logs", "Audit & Compliance", RiskLevel.HIGH),

            permission("ACCOUNT_VIEW", "View identity accounts", "Identity & Access", RiskLevel.HIGH),
            permission("ACCOUNT_STATUS_UPDATE", "Lock and unlock accounts", "Identity & Access", RiskLevel.CRITICAL),
            permission("ACCOUNT_ROLE_ASSIGN", "Assign roles to accounts", "Identity & Access", RiskLevel.CRITICAL),
            permission("ROLE_VIEW", "View roles", "Identity & Access", RiskLevel.MEDIUM),
            permission("ROLE_CREATE", "Create custom roles", "Identity & Access", RiskLevel.HIGH),
            permission("ROLE_UPDATE", "Update custom roles", "Identity & Access", RiskLevel.CRITICAL),
            permission("ROLE_DELETE", "Delete custom roles", "Identity & Access", RiskLevel.CRITICAL),
            permission("PERMISSION_VIEW", "View permission catalog", "Identity & Access", RiskLevel.MEDIUM),
            permission("PERMISSION_CREATE", "Register custom permissions", "Identity & Access", RiskLevel.CRITICAL),
            permission("PERMISSION_UPDATE", "Update custom permission metadata", "Identity & Access", RiskLevel.CRITICAL),
            permission("PERMISSION_DELETE", "Delete custom permissions", "Identity & Access", RiskLevel.CRITICAL),
            permission("SYSTEM_CONFIGURATION", "Manage system configuration", "System Administration", RiskLevel.CRITICAL),

            permission("SCORE_READ", "View loyalty scores", "Loyalty", RiskLevel.MEDIUM),
            permission("SCORE_ADJUST", "Adjust loyalty scores", "Loyalty", RiskLevel.CRITICAL),
            permission("SCORE_MANAGE", "Manage loyalty scoring", "Loyalty", RiskLevel.HIGH),
            permission("MEMBERSHIP_TIER_READ", "View membership tiers", "Loyalty", RiskLevel.LOW),
            permission("MEMBERSHIP_TIER_MANAGE", "Manage membership tiers", "Loyalty", RiskLevel.HIGH)
    );

    private static final Map<String, Definition> BY_CODE = DEFINITIONS.stream()
            .collect(Collectors.toUnmodifiableMap(Definition::code, Function.identity()));

    private SystemPermissionCatalog() {
    }

    public static List<Definition> definitions() {
        return DEFINITIONS;
    }

    public static Set<String> codes() {
        return BY_CODE.keySet();
    }

    public static boolean isSystemPermission(String code) {
        return code != null && BY_CODE.containsKey(code);
    }

    public static RiskLevel riskLevel(String code) {
        Definition definition = BY_CODE.get(code);
        return definition == null ? RiskLevel.MEDIUM : definition.riskLevel();
    }

    private static Definition permission(String code, String name, String module, RiskLevel riskLevel) {
        return new Definition(code, name, module, name, riskLevel);
    }
}
