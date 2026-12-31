import { Button, CircularProgress, Container, MenuItem, Select, Typography } from '@mui/material';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router';
import { AppHeader } from '../components/AppHeader';
import { ErrorAlert } from '../components/ErrorAlert';
import { useSchools } from './useSchools';

export function SchoolLayout() {
  const { schoolId } = useParams();
  const navigate = useNavigate();
  const { data: schools, error, isPending } = useSchools();
  const school = schools?.find((s) => s.id === schoolId);

  return (
    <>
      <AppHeader>
        {school && (
          <>
            <Select
              size="small"
              value={school.id}
              onChange={(event) => navigate(`/s/${event.target.value}/classes`)}
              inputProps={{ 'aria-label': 'School' }}
              sx={{ color: 'inherit', '& .MuiSvgIcon-root': { color: 'inherit' } }}
            >
              {schools!.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}
                </MenuItem>
              ))}
            </Select>
            {['classes', 'members'].map((page) => (
              <Button
                key={page}
                color="inherit"
                component={NavLink}
                to={`/s/${school.id}/${page}`}
                sx={{ '&.active': { textDecoration: 'underline' } }}
              >
                {page}
              </Button>
            ))}
          </>
        )}
      </AppHeader>
      <Container component="main" sx={{ py: 4 }}>
        <ErrorAlert errors={[error]} />
        {school ? (
          // The key resets page state when switching schools.
          <Outlet key={school.id} context={school} />
        ) : isPending ? (
          <CircularProgress aria-label="Loading" />
        ) : (
          !error && (
            <Typography>
              You do not have access to this school. <Link to="/">Go to your schools</Link>.
            </Typography>
          )
        )}
      </Container>
    </>
  );
}
