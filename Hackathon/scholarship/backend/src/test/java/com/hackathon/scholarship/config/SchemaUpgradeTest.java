package com.hackathon.scholarship.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;

import com.hackathon.scholarship.config.SchemaUpgrade.EnumColumn;

import jakarta.persistence.Entity;

/**
 * On MySQL, Hibernate creates a plain enum field as a native ENUM column and never changes it afterwards, so adding a value (like CANCELLED)
 * fails on an existing database. These tests keep that from coming back: every enum column is mapped as text, and the one-off conversion
 * of old columns writes the right statements.
 */
class SchemaUpgradeTest {

    @Test
    void everyEnumColumnIsMappedAsTextSoANewValueNeverNeedsASchemaChange() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        List<String> unmapped = new ArrayList<>();
        int enumFields = 0;
        for (BeanDefinition bd : scanner.findCandidateComponents("com.hackathon.scholarship.entity")) {
            Class<?> entity = Class.forName(bd.getBeanClassName());
            for (Field f : entity.getDeclaredFields()) {
                if (f.getType().isEnum()) {
                    enumFields++;
                    JdbcTypeCode code = f.getAnnotation(JdbcTypeCode.class);
                    if (code == null || code.value() != SqlTypes.VARCHAR) {
                        unmapped.add(entity.getSimpleName() + "." + f.getName());
                    }
                }
            }
        }
        assertTrue(enumFields >= 2, "the scan should find the enum fields (found " + enumFields + ")");
        assertEquals(List.of(), unmapped, "these enum fields would become native MySQL ENUM columns");
    }

    @Test
    void oldEnumColumnsAreConvertedToTextKeepingWhetherTheyMayBeEmpty() {
        List<String> sql = SchemaUpgrade.statements(List.of(new EnumColumn("applications", "status", false), new EnumColumn("users", "role", true)));
        assertEquals(2, sql.size());
        assertEquals("alter table `applications` modify column `status` varchar(30) not null", sql.get(0));
        assertEquals("alter table `users` modify column `role` varchar(30) null", sql.get(1));
        assertEquals(List.of(), SchemaUpgrade.statements(List.of()), "nothing to do on a database that has none");
    }

    @Test
    void namesAreNeverAbleToBreakOutOfTheStatement() {
        String sql = SchemaUpgrade.statements(List.of(new EnumColumn("t`; drop table users; --", "c", false))).get(0);
        assertFalse(sql.contains("`;"), sql);
        assertNotNull(sql);
    }
}
