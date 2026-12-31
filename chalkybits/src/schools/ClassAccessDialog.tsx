import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RoleSelect } from '../components/RoleSelect';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  addClassMember,
  classRoles,
  listClassMembers,
  listMembers,
  removeClassMember,
  setClassRole,
  type ClassRole,
} from '../lib/api';
import { useSchool } from './useSchools';

export function ClassAccessDialog({
  classId,
  name,
  onClose,
}: {
  classId: string;
  name: string;
  onClose: () => void;
}) {
  const school = useSchool();
  const queryClient = useQueryClient();
  const [newUser, setNewUser] = useState('');
  const [newRole, setNewRole] = useState<ClassRole>('viewer');
  const members = useQuery({ queryKey: ['members', school.id], queryFn: () => listMembers(school.id) });
  const access = useQuery({ queryKey: ['classMembers', classId], queryFn: () => listClassMembers(classId) });
  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['classMembers', classId] }),
        queryClient.invalidateQueries({ queryKey: ['classes', school.id] }),
      ]),
  });

  const emailOf = (userId: string) => members.data?.find((m) => m.userId === userId)?.email ?? userId;
  const others =
    members.data?.filter(
      (m) => m.status === 'active' && !access.data?.some((a) => a.userId === m.userId),
    ) ?? [];

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Access to {name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <ErrorAlert errors={[members.error, access.error, change.error]} />
          {access.data?.map((entry) => (
            <Stack key={entry.userId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography sx={{ flexGrow: 1 }}>{emailOf(entry.userId)}</Typography>
              <RoleSelect
                label="Role"
                accessibleName={`Role of ${emailOf(entry.userId)}`}
                value={entry.role}
                options={classRoles}
                onChange={(role) => change.mutate(() => setClassRole(classId, entry.userId, role))}
              />
              <Button onClick={() => change.mutate(() => removeClassMember(classId, entry.userId))}>
                Remove
              </Button>
            </Stack>
          ))}
          <Stack direction="row" spacing={1}>
            <TextField
              select
              size="small"
              label="Add person"
              value={others.some((m) => m.userId === newUser) ? newUser : ''}
              onChange={(event) => setNewUser(event.target.value)}
              sx={{ flexGrow: 1 }}
            >
              {others.map((m) => (
                <MenuItem key={m.userId} value={m.userId}>
                  {m.email}
                </MenuItem>
              ))}
            </TextField>
            <RoleSelect label="New role" value={newRole} options={classRoles} onChange={setNewRole} />
            <Button
              variant="contained"
              disabled={!others.some((m) => m.userId === newUser) || change.isPending}
              onClick={() => change.mutate(() => addClassMember(school.id, classId, newUser, newRole))}
            >
              Add
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
