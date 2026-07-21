package ru.ildar.schoolpoint.role.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.roleassignment.dto.RoleSummaryResponse;
import ru.ildar.schoolpoint.roleassignment.mapper.RoleResponseMapper;

import java.util.List;

@Service
public class RoleService {

    private static final Logger log = LoggerFactory.getLogger(RoleService.class);

    private final RoleRepository roleRepository;
    private final RoleResponseMapper roleResponseMapper;

    public RoleService(RoleRepository roleRepository, RoleResponseMapper roleResponseMapper) {
        this.roleRepository = roleRepository;
        this.roleResponseMapper = roleResponseMapper;
    }

    @Transactional(readOnly = true)
    public List<RoleSummaryResponse> getRoles() {
        List<RoleSummaryResponse> result = roleResponseMapper.toSummaryList(roleRepository.findAllByOrderByPriorityDesc());
        log.debug("ROLE_LIST_REQUESTED count={}", result.size());
        return result;
    }
}
