import { Alert, Button, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert } from '../components/ErrorAlert';
import { RoleSelect } from '../components/RoleSelect';
import {
  createInvite,
  listInvites,
  listMembers,
  removeMember,
  revokeInvite,
  schoolRoles,
  setMember,
  type SchoolRole,
} from '../lib/api';
import { useSchool } from './useSchools';

type Member = Awaited<ReturnType<typeof listMembers>>[number];

export function MembersPage() {
  const school = useSchool();
  const admin = school.role === 'admin';
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState<Member>();
  const members = useQuery({ queryKey: ['members', school.id], queryFn: () => listMembers(school.id) });
  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    // Changing your own role also changes what the rest of the app offers.
    onSettled: () => queryClient.invalidateQueries(),
  });

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Members
      </Typography>
      <ErrorAlert errors={[members.error, change.error]} />
      <List>
        {members.data?.map((member) => (
          <ListItem key={member.userId} divider disableGutters sx={{ flexWrap: 'wrap', gap: 1 }}>
            <ListItemText
              primary={member.email}
              secondary={[!admin && member.role, member.status === 'suspended' && 'suspended']
                .filter(Boolean)
                .join(' · ')}
            />
            {admin && (
              <>
                <RoleSelect
                  label="Role"
                  accessibleName={`Role of ${member.email}`}
                  value={member.role}
                  options={schoolRoles}
                  onChange={(role) =>
                    change.mutate(() => setMember(school.id, member.userId, role, member.status))
                  }
                />
                <Button
                  onClick={() =>
                    change.mutate(() =>
                      setMember(
                        school.id,
                        member.userId,
                        member.role,
                        member.status === 'active' ? 'suspended' : 'active',
                      ),
                    )
                  }
                >
                  {member.status === 'active' ? 'Suspend' : 'Reactivate'}
                </Button>
                <Button color="error" onClick={() => setRemoving(member)}>
                  Remove
                </Button>
              </>
            )}
          </ListItem>
        ))}
      </List>
      {admin && <Invites />}
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.email}?`}
          text="They lose access to this school and all its classes at once."
          action="Remove from school"
          onConfirm={() => change.mutate(() => removeMember(school.id, removing.userId))}
          onClose={() => setRemoving(undefined)}
        />
      )}
    </Stack>
  );
}

function Invites() {
  const school = useSchool();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<SchoolRole>('teacher');
  const [link, setLink] = useState<{ email: string; url: string }>();
  const invites = useQuery({ queryKey: ['invites', school.id], queryFn: () => listInvites(school.id) });
  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['invites', school.id] }),
  });

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get('email'));
    setLink(undefined);
    change.mutate(async () => {
      const token = await createInvite(school.id, email, role);
      // After the # the token is not sent to the web server, so it stays out of its logs.
      setLink({ email, url: `${window.location.origin}/invite#${token}` });
      form.reset();
    });
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h2">
        Invites
      </Typography>
      <ErrorAlert errors={[invites.error, change.error]} />
      <Stack component="form" direction="row" spacing={1} onSubmit={invite}>
        <TextField name="email" type="email" size="small" label="Email to invite" required />
        <RoleSelect label="Invite as" value={role} options={schoolRoles} onChange={setRole} />
        <Button type="submit" variant="contained" disabled={change.isPending}>
          Create invite link
        </Button>
      </Stack>
      {link && (
        <Alert severity="success">
          Send this link to {link.email}. It works once, for 7 days, and is only shown now.
          <TextField
            fullWidth
            size="small"
            value={link.url}
            slotProps={{ htmlInput: { readOnly: true, 'aria-label': 'Invite link' } }}
            onFocus={(event) => event.target.select()}
            sx={{ mt: 1 }}
          />
        </Alert>
      )}
      <List>
        {invites.data?.map((item) => (
          <ListItem key={item.id} divider disableGutters>
            <ListItemText
              primary={item.email}
              secondary={`${item.role} · ${
                new Date(item.expires_at) < new Date()
                  ? 'expired'
                  : `expires ${new Date(item.expires_at).toLocaleDateString()}`
              }`}
            />
            <Button onClick={() => change.mutate(() => revokeInvite(item.id))}>Revoke</Button>
          </ListItem>
        ))}
      </List>
    </Stack>
  );
}
