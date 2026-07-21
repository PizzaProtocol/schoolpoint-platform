package ru.ildar.schoolpoint.audit.javers;

import org.javers.core.diff.Change;
import org.javers.core.diff.changetype.*;
import org.javers.core.diff.changetype.container.*;
import org.javers.core.diff.changetype.map.*;
import org.javers.core.metamodel.object.GlobalId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.annotation.AuditIgnore;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Component
public class AuditChangeMapper {

    private static final Logger log = LoggerFactory.getLogger(AuditChangeMapper.class);

    public List<ContentDetails.FieldChange> toFieldChanges(List<Change> changes) {
        if (changes == null || changes.isEmpty()) return List.of();
        List<ContentDetails.FieldChange> result = new ArrayList<>();
        for (Change change : changes) {
            if (isAuditIgnoreField(change)) continue;
            mapChange(change, result);
        }
        return result;
    }

    private void mapChange(Change change, List<ContentDetails.FieldChange> result) {
        if (change instanceof MapChange mc) {
            handleMapChange(mc, result);
        } else if (change instanceof ContainerChange cc) {
            handleCollectionChange(cc, result);
        } else if (change instanceof ValueChange vc) {
            result.add(new ContentDetails.FieldChange(propertyPath(vc), vc.getLeft(), vc.getRight()));
        } else if (change instanceof ReferenceChange rc) {
            String path = propertyPath(rc);
            Object oldRef = rc.getLeft() != null ? rc.getLeft().value() : null;
            Object newRef = rc.getRight() != null ? rc.getRight().value() : null;
            result.add(new ContentDetails.FieldChange(path, oldRef, newRef));
        } else if (change instanceof NewObject no) {
            no.getAffectedObject().ifPresent(v ->
                result.add(new ContentDetails.FieldChange(".", null, v)));
        } else if (change instanceof ObjectRemoved or) {
            or.getAffectedObject().ifPresent(v ->
                result.add(new ContentDetails.FieldChange(".", v, null)));
        } else if (change instanceof InitialValueChange ivc) {
            result.add(new ContentDetails.FieldChange(propertyPath(ivc), null, ivc.getRight()));
        } else if (change instanceof TerminalValueChange tvc) {
            result.add(new ContentDetails.FieldChange(propertyPath(tvc), tvc.getLeft(), null));
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private void handleMapChange(MapChange mc, List<ContentDetails.FieldChange> result) {
        String path = propertyPath(mc);
        List<EntryChange> entries = (List) mc.getEntryChanges();
        for (EntryChange entry : entries) {
            String entryPath = path + "." + entry.getKey();
            if (entry instanceof EntryAdded ea) {
                result.add(new ContentDetails.FieldChange(entryPath, null, ea.getValue()));
            } else if (entry instanceof EntryRemoved er) {
                result.add(new ContentDetails.FieldChange(entryPath, er.getValue(), null));
            } else if (entry instanceof EntryValueChange evc) {
                result.add(new ContentDetails.FieldChange(entryPath, evc.getLeftValue(), evc.getRightValue()));
            }
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private void handleCollectionChange(ContainerChange cc, List<ContentDetails.FieldChange> result) {
        String path = propertyPath(cc);
        boolean isSet = cc instanceof SetChange || cc instanceof ArrayChange;

        List<ContainerElementChange> elements = (List) cc.getChanges();
        for (ContainerElementChange elem : elements) {
            if (elem instanceof ValueAdded va) {
                String elemPath = isSet
                    ? path + "[added]"
                    : path + "[" + va.getIndex() + "]";
                result.add(new ContentDetails.FieldChange(elemPath, null, va.getValue()));
            } else if (elem instanceof ValueRemoved vr) {
                String elemPath = isSet
                    ? path + "[removed]"
                    : path + "[" + vr.getIndex() + "]";
                result.add(new ContentDetails.FieldChange(elemPath, vr.getValue(), null));
            } else if (elem instanceof ElementValueChange evc) {
                int idx = evc.getIndex() != null ? evc.getIndex() : 0;
                result.add(new ContentDetails.FieldChange(
                    path + "[" + idx + "]", evc.getLeftValue(), evc.getRightValue()));
            }
        }
    }

    private static String propertyPath(PropertyChange<?> change) {
        if (change == null) return ".";
        String name = change.getPropertyNameWithPath();
        return name != null && !name.isEmpty() ? name : ".";
    }

    private boolean isAuditIgnoreField(Change change) {
        if (!(change instanceof PropertyChange<?> pc)) return false;
        String propertyName = pc.getPropertyName();
        if (propertyName == null) return false;

        GlobalId gid = change.getAffectedGlobalId();
        if (gid == null) return false;

        String typeName = gid.getTypeName();
        if (typeName == null) return false;

        try {
            Class<?> clazz = Class.forName(typeName);
            return findAuditIgnoreOnField(clazz, propertyName);
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    private static boolean findAuditIgnoreOnField(Class<?> clazz, String fieldName) {
        Class<?> current = clazz;
        while (current != null && current != Object.class) {
            try {
                Field field = current.getDeclaredField(fieldName);
                return field.isAnnotationPresent(AuditIgnore.class);
            } catch (NoSuchFieldException e) {
                current = current.getSuperclass();
            }
        }
        return false;
    }
}
