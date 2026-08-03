package com.project.authservice.repository;

import java.util.Optional;

import com.project.authservice.entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.project.authservice.enums.AccountStatus;

public interface AccountRepository extends JpaRepository<Account, Long> {

	boolean existsByEmail(String email);

	Optional<Account> findByEmail(String email);

	@Query(value = """
			SELECT DISTINCT a FROM Account a
			LEFT JOIN a.roles r
			WHERE (:keyword IS NULL OR LOWER(a.email) LIKE LOWER(CONCAT('%', :keyword, '%')))
			  AND (:status IS NULL OR a.status = :status)
			  AND (:roleId IS NULL OR r.id = :roleId)
			""",
			countQuery = """
			SELECT COUNT(DISTINCT a.id) FROM Account a
			LEFT JOIN a.roles r
			WHERE (:keyword IS NULL OR LOWER(a.email) LIKE LOWER(CONCAT('%', :keyword, '%')))
			  AND (:status IS NULL OR a.status = :status)
			  AND (:roleId IS NULL OR r.id = :roleId)
			""")
	Page<Account> search(@Param("keyword") String keyword,
			@Param("status") AccountStatus status,
			@Param("roleId") Long roleId,
			Pageable pageable);

	java.util.List<Account> findAllByRolesId(Long roleId);

	boolean existsByRolesId(Long roleId);

	@Query("""
			SELECT COUNT(DISTINCT a.id) FROM Account a JOIN a.roles r
			WHERE r.code = :roleCode
			  AND a.status = :status
			  AND a.isEnabled = true
			  AND a.isDeleted = false
			""")
	long countActiveAccountsByRoleCode(@Param("roleCode") String roleCode,
			@Param("status") AccountStatus status);
}
