package com.project.authservice.dto;

public record RoleOptionDto(
        Long id,
        String code,
        String name,
        boolean systemRole,
        boolean assignable) {
}
