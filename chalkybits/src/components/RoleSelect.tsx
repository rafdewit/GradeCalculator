import { MenuItem, TextField } from '@mui/material';

export function RoleSelect<T extends string>({
  label,
  accessibleName,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  /** For screen readers, when the visible label alone does not say whose role it is. */
  accessibleName?: string;
  value: T;
  options: T[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
      sx={{ minWidth: 130 }}
      slotProps={
        accessibleName
          ? { select: { SelectDisplayProps: { 'aria-label': accessibleName, 'aria-labelledby': undefined } } }
          : undefined
      }
    >
      {options.map((option) => (
        <MenuItem key={option} value={option}>
          {option}
        </MenuItem>
      ))}
    </TextField>
  );
}
