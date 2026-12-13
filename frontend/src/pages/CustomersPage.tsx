import React, { useEffect, useState } from 'react';
import { Search, UserPlus, Eye, Trash2, Users } from 'lucide-react';
import { api } from '../services/api';
import { CallRecord, ConversationRecord, Customer, LanguageCode } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';

export const CustomersPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [interestFilter, setInterestFilter] = useState('all');
  const [langFilter, setLangFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    company: '',
    requirement: '',
    budget_amount: '',
    interest_level: 'medium',
    preferred_callback_time: '',
    preferred_language: 'en' as LanguageCode,
  });
  const [formError, setFormError] = useState<string | null>(null);

  const [profile, setProfile] = useState<{
    customer: Customer;
    calls: CallRecord[];
    conversations: ConversationRecord[];
  } | null>(null);

  const loadCustomers = () => {
    setLoading(true);
    api
      .listCustomers({
        search: search || undefined,
        qualification_status: statusFilter,
        interest_level: interestFilter,
        language: langFilter,
      })
      .then((res) => setCustomers(res.items))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCustomers();
  }, [refreshTick, statusFilter, interestFilter, langFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadCustomers();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim() || !form.phone.trim()) {
      setFormError('Customer name and phone number are required.');
      return;
    }
    if (form.budget_amount && Number(form.budget_amount) < 0) {
      setFormError('Budget cannot be negative.');
      return;
    }
    try {
      await api.createCustomer({
        name: form.name.trim(),
        phone: form.phone.trim(),
        company: form.company.trim() || undefined,
        requirement: form.requirement.trim() || undefined,
        budget_amount: form.budget_amount ? Number(form.budget_amount) : undefined,
        interest_level: form.interest_level,
        preferred_callback_time: form.preferred_callback_time.trim() || undefined,
        preferred_language: form.preferred_language,
      });
      setCreateOpen(false);
      setForm({
        name: '',
        phone: '',
        company: '',
        requirement: '',
        budget_amount: '',
        interest_level: 'medium',
        preferred_callback_time: '',
        preferred_language: 'en',
      });
      loadCustomers();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save customer');
    }
  };

  const openProfile = async (customerId: string) => {
    const res = await api.getCustomerProfile(customerId);
    setProfile(res);
  };

  const handleDelete = async (customerId: string) => {
    await api.deleteCustomer(customerId);
    loadCustomers();
  };

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Search & Filters Bar */}
      <div className="glass-panel rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, company, requirement..."
              className="w-full rounded-2xl bg-white/80 border border-indigo-200 pl-9 pr-4 py-2 text-xs font-semibold text-indigo-950"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
          >
            <option value="all">All Statuses</option>
            <option value="qualified">Qualified</option>
            <option value="follow_up_needed">Follow-up Needed</option>
            <option value="pending">Pending</option>
            <option value="unqualified">Unqualified</option>
          </select>
          <select
            value={interestFilter}
            onChange={(e) => setInterestFilter(e.target.value)}
            className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
          >
            <option value="all">All Interest</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">None</option>
          </select>
          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
          >
            <option value="all">All Languages</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="ta">Tamil</option>
          </select>
          <button
            type="submit"
            className="rounded-2xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Search
          </button>
        </form>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      {/* Customer List */}
      {loading ? (
        <div className="glass-panel rounded-3xl h-56 animate-pulse" />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers match your filters"
          description="Try clearing search filters, adding a customer manually, or running an AI voice call."
        />
      ) : (
        <div className="glass-panel rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-indigo-100/70 text-indigo-950 font-extrabold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Requirement</th>
                  <th className="px-4 py-3.5">Budget</th>
                  <th className="px-4 py-3.5">Interest</th>
                  <th className="px-4 py-3.5">Callback</th>
                  <th className="px-4 py-3.5">Qualification</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-200/40">
                {customers.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-indigo-50/60 transition">
                    <td className="px-5 py-3.5">
                      <p className="font-extrabold text-indigo-950 text-sm">{c.name}</p>
                      <p className="text-indigo-800/70">{c.phone} {c.company ? `· ${c.company}` : ''}</p>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="font-semibold text-indigo-950 line-clamp-2">{c.requirement || '—'}</p>
                      {c.previous_requirements.length > 0 && (
                        <span className="text-[10px] font-bold text-amber-700">
                          {c.previous_requirements.length} requirement update(s)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-indigo-950">{c.budget_text || '—'}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={c.interest_level} />
                    </td>
                    <td className="px-4 py-3.5 text-indigo-900 font-semibold">{c.preferred_callback_time || '—'}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge value={c.qualification_status} />
                        <span className="font-bold text-indigo-900/70">{c.qualification_score}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => openProfile(c.customer_id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-100 hover:bg-indigo-200 px-2.5 py-1.5 font-bold text-indigo-900 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Profile
                      </button>
                      <button
                        onClick={() => handleDelete(c.customer_id)}
                        className="inline-flex items-center rounded-xl bg-rose-100 hover:bg-rose-200 p-1.5 text-rose-700 cursor-pointer"
                        title="Delete customer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Customer Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Customer Lead">
        <form onSubmit={handleCreate} className="space-y-3">
          {formError && <p className="text-xs font-bold text-rose-600">{formError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Full Name *"
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone (+91 ...) *"
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            />
            <input
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Company"
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={form.budget_amount}
              onChange={(e) => setForm({ ...form, budget_amount: e.target.value })}
              placeholder="Budget (INR)"
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            />
            <select
              value={form.interest_level}
              onChange={(e) => setForm({ ...form, interest_level: e.target.value })}
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            >
              <option value="high">High Interest</option>
              <option value="medium">Medium Interest</option>
              <option value="low">Low Interest</option>
              <option value="none">Not Interested</option>
            </select>
            <select
              value={form.preferred_language}
              onChange={(e) => setForm({ ...form, preferred_language: e.target.value as LanguageCode })}
              className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="ta">Tamil</option>
            </select>
          </div>
          <input
            value={form.requirement}
            onChange={(e) => setForm({ ...form, requirement: e.target.value })}
            placeholder="Business Requirement"
            className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
          />
          <input
            value={form.preferred_callback_time}
            onChange={(e) => setForm({ ...form, preferred_callback_time: e.target.value })}
            placeholder="Preferred Callback Time (e.g. Tomorrow 4:00 PM)"
            className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl bg-indigo-100 px-4 py-2 text-xs font-bold text-indigo-900">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-gradient-to-r from-indigo-600 to-teal-500 px-4 py-2 text-xs font-bold text-white cursor-pointer">
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile Modal */}
      <Modal
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        title={profile?.customer.name || 'Customer Profile'}
        subtitle={`${profile?.customer.phone || ''} · ${profile?.customer.total_interactions || 0} interaction(s)`}
        maxWidth="max-w-3xl"
      >
        {profile && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-indigo-50/80 p-3">
                <span className="font-bold text-indigo-900/60 block">Budget</span>
                <span className="text-sm font-extrabold text-indigo-950">{profile.customer.budget_text || '—'}</span>
              </div>
              <div className="rounded-2xl bg-indigo-50/80 p-3">
                <span className="font-bold text-indigo-900/60 block">Qualification</span>
                <StatusBadge value={profile.customer.qualification_status} />
              </div>
              <div className="rounded-2xl bg-indigo-50/80 p-3">
                <span className="font-bold text-indigo-900/60 block">Callback</span>
                <span className="font-bold text-indigo-950">{profile.customer.preferred_callback_time || '—'}</span>
              </div>
              <div className="rounded-2xl bg-indigo-50/80 p-3">
                <span className="font-bold text-indigo-900/60 block">Language</span>
                <span className="font-bold text-indigo-950 uppercase">{profile.customer.preferred_language}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-4">
              <p className="font-extrabold text-indigo-950">Current Requirement & Follow-Up Recommendation</p>
              <p className="mt-1 text-sm font-semibold text-indigo-950">{profile.customer.requirement || 'Not captured'}</p>
              <p className="mt-1 text-indigo-900/80">{profile.customer.follow_up_recommendation}</p>
            </div>

            {profile.customer.previous_requirements.length > 0 && (
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4">
                <p className="font-extrabold text-amber-950 mb-2">Requirement Change History</p>
                {profile.customer.previous_requirements.map((pr, idx) => (
                  <p key={idx} className="text-amber-900">
                    • Changed from <strong>{pr.old_requirement || 'N/A'}</strong> → <strong>{pr.new_requirement}</strong> ({pr.reason})
                  </p>
                ))}
              </div>
            )}

            {profile.customer.contradictions_log.length > 0 && (
              <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-4">
                <p className="font-extrabold text-rose-950 mb-2">Contradiction Log</p>
                {profile.customer.contradictions_log.map((cl, idx) => (
                  <p key={idx} className="text-rose-900">
                    • {cl.field}: {cl.old_value} vs {cl.new_value} ({cl.resolved ? 'Resolved' : 'Pending'})
                  </p>
                ))}
              </div>
            )}

            <div>
              <p className="font-extrabold text-indigo-950 mb-2">Past Calls ({profile.calls.length}) & Conversations ({profile.conversations.length})</p>
              <div className="space-y-2">
                {profile.calls.map((call) => (
                  <div key={call.call_id} className="rounded-2xl bg-white/75 border border-indigo-200 p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-indigo-950">{call.call_id} ({call.direction})</p>
                      <p className="text-indigo-900/75">{call.summary}</p>
                    </div>
                    <StatusBadge value={call.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
