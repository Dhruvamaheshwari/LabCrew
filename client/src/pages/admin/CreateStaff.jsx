import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/ui/Blocks';
import { Card, CardBody } from '../../components/ui';
import { CredentialsModal } from '../../components/ui/Modal';
import UserForm from '../../components/UserForm';
import { post } from '../../services/api';
import { errMsg } from '../../utils/format';

export default function CreateStaff() {
  const nav = useNavigate();
  const [creds, setCreds] = useState(null);
  const [key, setKey] = useState(0);
  const submit = async (v) => {
    try {
      const r = await post('/staff', { ...v, email: v.email || '', password: v.password || '' });
      toast.success(`${r.user.name} added`);
      setCreds({ username: r.user.username, password: r.temporaryPassword });
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="Create Staff" description="Assign a unique username and a temporary password. The staff member must change it at first sign-in." />
      <Card className="max-w-2xl"><CardBody><UserForm key={key} onSubmit={submit} onCancel={() => nav('/admin/staff')} submitLabel="Create staff account" designationLabel="Designation (e.g. Lab Technician)" withSalary /></CardBody></Card>
      <CredentialsModal open={!!creds} onClose={() => { setCreds(null); setKey((k) => k + 1); nav('/admin/staff'); }} username={creds?.username} password={creds?.password} title="Staff account created" />
    </>
  );
}
