-- Проверка: отсутствие OPERATION_FAILED после рефакторинга
SELECT event_type, result, actor_type, 
       CASE WHEN event_type = 'OPERATION_FAILED' THEN '❌ FALLBACK' ELSE '✅' END as status
FROM audit_events
WHERE created_at > NOW() - INTERVAL '1 hour'
ORDER BY created_at DESC;

-- Если есть OPERATION_FAILED, показать детали
SELECT event_type, result, actor_type, details->>'reason' as reason,
       details->>'httpMethod' as http_method,
       details->>'requestPath' as request_path
FROM audit_events
WHERE event_type = 'OPERATION_FAILED'
  AND created_at > NOW() - INTERVAL '1 hour'
ORDER BY created_at DESC;

-- Статистика по типам
SELECT event_type, COUNT(*) as cnt
FROM audit_events
WHERE created_at > NOW() - INTERVAL '1 hour'
GROUP BY event_type
ORDER BY cnt DESC;
