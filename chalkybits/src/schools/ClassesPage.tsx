import { Button, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useSession } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert } from '../components/ErrorAlert';
import { createClass, deleteClass, listClasses, updateClass } from '../lib/api';
import { ClassAccessDialog } from './ClassAccessDialog';
import { useSchool } from './useSchools';

type Class = Awaited<ReturnType<typeof listClasses>>[number];

export function ClassesPage() {
  const school = useSchool();
  const userId = useSession()!.user.id;
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState<Class>();
  const [deleting, setDeleting] = useState<Class>();
  const classes = useQuery({
    queryKey: ['classes', school.id],
    queryFn: () => listClasses(school.id, userId),
  });
  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['classes', school.id] }),
  });

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name')).trim();
    if (name) change.mutate(() => createClass(school.id, name), { onSuccess: () => form.reset() });
  }

  function rename(item: Class) {
    const name = window.prompt('New name', item.name)?.trim();
    if (name) change.mutate(() => updateClass(item.id, { name }));
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Classes
      </Typography>
      <ErrorAlert errors={[classes.error, change.error]} />
      {school.role !== 'staff' && (
        <Stack component="form" direction="row" spacing={1} onSubmit={create}>
          <TextField name="name" size="small" label="New class name" required />
          <Button type="submit" variant="contained" disabled={change.isPending}>
            Create class
          </Button>
        </Stack>
      )}
      {classes.data?.length === 0 && <Typography>No classes yet.</Typography>}
      <List>
        {classes.data?.map((item) => {
          const manages = school.role === 'admin' || item.myRole === 'owner';
          const archived = item.archived_at !== null;
          return (
            <ListItem key={item.id} divider disableGutters sx={{ flexWrap: 'wrap', gap: 1 }}>
              <ListItemText
                primary={item.name}
                secondary={[item.myRole, archived && 'archived, read-only'].filter(Boolean).join(' · ')}
              />
              {manages && (
                <>
                  <Button onClick={() => setSharing(item)}>Access</Button>
                  <Button onClick={() => rename(item)}>Rename</Button>
                  <Button
                    onClick={() =>
                      change.mutate(() =>
                        updateClass(item.id, { archived_at: archived ? null : new Date().toISOString() }),
                      )
                    }
                  >
                    {archived ? 'Restore' : 'Archive'}
                  </Button>
                  {archived && (
                    <Button color="error" onClick={() => setDeleting(item)}>
                      Delete
                    </Button>
                  )}
                </>
              )}
            </ListItem>
          );
        })}
      </List>
      {sharing && <ClassAccessDialog classId={sharing.id} name={sharing.name} onClose={() => setSharing(undefined)} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          text="Its students and grades are deleted for good. This cannot be undone."
          action="Delete for good"
          onConfirm={() => change.mutate(() => deleteClass(deleting.id))}
          onClose={() => setDeleting(undefined)}
        />
      )}
    </Stack>
  );
}
