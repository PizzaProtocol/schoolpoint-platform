public class BlockRegistry {
    public static final List<Map.Entry<BlockType, BlockDefinition>> DEFINITIONS = List.of(
        Map.entry(BlockType.ACTIVITY_REFERENCE, new BlockDefinition(...)),
        Map.entry(BlockType.QUESTION_REFERENCE, new BlockDefinition(...)),
        Map.entry(BlockType.STICKY_NOTE, new BlockDefinition(...)) // <-- ДОБАВИТЬ СЮДА
    );

    // ...