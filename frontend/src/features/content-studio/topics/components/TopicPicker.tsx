import { useEffect, useState } from 'react';
import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import { useTopics } from '../hooks/useTopics';
import type { Topic, TopicContext } from '../types/Topic';

/** Дебаунс поиска: один запрос на паузу ввода, а не на каждый keystroke. */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Размер страницы picker'а: сервер-side поиск + ограниченный первый page.
 * Полный список НЕ грузится — при тысячах тем работает поиск.
 */
const PICKER_PAGE_SIZE = 20;

interface TopicPickerProps {
  context: TopicContext;
  value: Topic | null;
  onChange: (topic: Topic | null) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
}

/**
 * Поисковая выборка темы (server-side): ввод → debounce → GET topics?search=…
 * Выбранная тема живёт во внешнем состоянии (полный объект), поэтому корректно
 * отображается даже вне текущей страницы результатов. Отклонённые/устаревшие
 * ответы не могут перезаписать актуальные: React Query хранит данные только
 * текущего ключа (search входит в queryKey), а без keepPreviousData переход
 * между ключами показывает Loading.
 * <p>
 * inputValue контролируется явно: вне фокуса поле показывает название выбранной
 * темы, в фокусе — строку поиска (без склейки с названием темы).
 */
export const TopicPicker: React.FC<TopicPickerProps> = ({
  context,
  value,
  onChange,
  disabled = false,
  label = 'Тема',
  placeholder = 'Поиск темы…',
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useTopics(context, {
    search: debouncedSearch || undefined,
    page: 0,
    size: PICKER_PAGE_SIZE,
    sort: 'sortOrder,asc',
  });

  const options = query.data ?? [];

  const handleChange = (_event: React.SyntheticEvent, next: Topic | null) => {
    // После выбора сбросить строку поиска: поле показывает название темы,
    // повторное открытие снова покажет «недавние» темы первой страницы.
    setSearchInput('');
    onChange(next);
  };

  const noOptionsText = query.isLoading
    ? undefined
    : debouncedSearch
      ? 'Темы не найдены'
      : 'В текущем учебном контексте пока нет тем';

  return (
    <Autocomplete<Topic, false, false, false>
      value={value}
      onChange={handleChange}
      inputValue={focused ? searchInput : (value ? value.title : searchInput)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onInputChange={(_event, next, reason) => {
        if (reason === 'input') setSearchInput(next);
      }}
      options={options}
      getOptionLabel={(option) => option.title}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      filterOptions={(opts) => opts}
      loading={query.isLoading}
      loadingText="Загрузка тем…"
      disabled={disabled}
      size="small"
      noOptionsText={noOptionsText}
      renderOption={(props, option) => {
        const { key, ...rest } = props;
        const traits = [
          option.subjectName,
          option.status === 'DRAFT' ? 'Черновик' : option.status === 'PUBLISHED' ? 'Опубликована' : 'Архив',
        ].filter((part): part is string => Boolean(part));
        return (
          <Box component="li" key={key} {...rest} sx={{ display: 'block', px: 1.5, py: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{option.title}</Typography>
            {traits.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} noWrap>
                {traits.join(' · ')}
              </Typography>
            )}
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          label={label}
          placeholder={placeholder}
          error={query.isError}
          helperText={query.isError ? 'Не удалось загрузить темы' : undefined}
        />
      )}
      sx={{
        '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 },
      }}
    />
  );
};

export default TopicPicker;