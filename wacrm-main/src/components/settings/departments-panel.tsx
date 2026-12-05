'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Building2,
  Check,
  GitBranch,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useDepartment, type Department } from '@/contexts/department-context';
import { SettingsPanelHead } from './settings-panel-head';

const PRESET_COLORS = [
  { name: 'Emerald', value: '#10b981' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Cyan', value: '#06b6d4' },
];

export function DepartmentsPanel() {
  const { departments, refreshDepartments, loading } = useDepartment();

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#10b981');
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [selectedPipelineIds, setSelectedPipelineIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Available channels & pipelines fetched from API
  const [availableChannels, setAvailableChannels] = useState<any[]>([]);
  const [availablePipelines, setAvailablePipelines] = useState<any[]>([]);

  // Delete modal state
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadChannelsAndPipelines = async () => {
    try {
      const supabase = createClient();
      const [chRes, pipRes] = await Promise.all([
        fetch('/api/channels/whatsapp'),
        supabase.from('pipelines').select('id, name, department_id').order('created_at'),
      ]);
      if (chRes.ok) {
        const data = await chRes.json();
        setAvailableChannels(data.channels || []);
      }
      if (!pipRes.error && Array.isArray(pipRes.data)) {
        setAvailablePipelines(pipRes.data);
      }
    } catch {
      // ignore
    }
  };

  const handleOpenCreate = () => {
    setEditingDept(null);
    setName('');
    setDescription('');
    setColor('#10b981');
    setSelectedChannelIds([]);
    setSelectedPipelineIds([]);
    loadChannelsAndPipelines();
    setModalOpen(true);
  };

  const handleOpenEdit = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setDescription(dept.description || '');
    setColor(dept.color || '#10b981');
    setSelectedChannelIds(dept.channels?.map((c) => c.id) || []);
    setSelectedPipelineIds(dept.pipelines?.map((p) => p.id) || []);
    loadChannelsAndPipelines();
    setModalOpen(true);
  };

  const toggleChannel = (channelId: string) => {
    setSelectedChannelIds((prev) =>
      prev.includes(channelId)
        ? prev.filter((id) => id !== channelId)
        : [...prev, channelId]
    );
  };

  const togglePipeline = (pipelineId: string) => {
    setSelectedPipelineIds((prev) =>
      prev.includes(pipelineId)
        ? prev.filter((id) => id !== pipelineId)
        : [...prev, pipelineId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Department name is required');
      return;
    }

    setSaving(true);
    try {
      if (editingDept) {
        // Update
        const res = await fetch(`/api/departments/${editingDept.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            color,
            channel_ids: selectedChannelIds,
            pipeline_ids: selectedPipelineIds,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to update department');
        }

        toast.success(`Department "${name}" updated`);
      } else {
        // Create
        const res = await fetch('/api/departments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            color,
            channel_ids: selectedChannelIds,
            pipeline_ids: selectedPipelineIds,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to create department');
        }

        toast.success(`Department "${name}" created`);
      }

      setModalOpen(false);
      await refreshDepartments();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/departments/${deleteId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete department');
      }
      toast.success('Department deleted');
      setDeleteId(null);
      await refreshDepartments();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="max-w-4xl animate-in fade-in-50 space-y-6 duration-200">
      <div className="flex items-start justify-between gap-4">
        <SettingsPanelHead
          title="Departments"
          description="Isolate your WhatsApp numbers into dedicated teams (e.g. Sales, Support). Each department manages its own flows, broadcasts, and pipelines."
        />
        <Button
          onClick={handleOpenCreate}
          size="sm"
          className="shrink-0 gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>New Department</span>
        </Button>
      </div>

      {loading ? (
        <div className="flex h-36 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : departments.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <Building2 className="h-10 w-10 text-muted-foreground/60 mb-3" />
            <p className="text-sm font-medium text-foreground">No departments configured yet</p>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              Create your first department (like Sales or Customer Support) and assign a WhatsApp phone number to it.
            </p>
            <Button onClick={handleOpenCreate} size="sm" className="mt-4 gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Create Department</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {departments.map((dept) => (
            <Card key={dept.id} className="relative overflow-hidden border-border/70 hover:border-border transition-colors">
              <div
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: dept.color }}
              />
              <CardHeader className="pb-3 pt-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: dept.color }}
                    />
                    <CardTitle className="text-base font-semibold">{dept.name}</CardTitle>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={() => handleOpenEdit(dept)}
                      title="Edit department"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteId(dept.id)}
                      title="Delete department"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {dept.description && (
                  <CardDescription className="text-xs mt-1 line-clamp-2">
                    {dept.description}
                  </CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-3 pt-0 text-xs">
                {/* Linked WhatsApp Numbers */}
                <div className="rounded-lg border border-border/50 bg-muted/30 p-2.5">
                  <span className="text-[11px] font-medium text-muted-foreground block mb-1.5">
                    Assigned WhatsApp Numbers
                  </span>
                  {dept.channels && dept.channels.length > 0 ? (
                    <div className="space-y-1.5">
                      {dept.channels.map((ch) => (
                        <div
                          key={ch.id}
                          className="flex items-center justify-between text-xs font-mono bg-background/80 rounded px-2 py-1 border border-border/40"
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Phone className="h-3 w-3 text-emerald-400 shrink-0" />
                            <span className="truncate">{ch.channel_name}</span>
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {ch.display_phone_number || ch.phone_number_id}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground italic">
                      No phone numbers linked yet. Click edit to assign one.
                    </p>
                  )}
                </div>

                {/* Linked Pipelines */}
                <div className="rounded-lg border border-border/50 bg-muted/30 p-2.5">
                  <span className="text-[11px] font-medium text-muted-foreground block mb-1.5">
                    Assigned Pipelines
                  </span>
                  {dept.pipelines && dept.pipelines.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {dept.pipelines.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 text-[11px] bg-background/80 rounded px-2 py-0.5 border border-border/40"
                        >
                          <GitBranch className="h-3 w-3 text-primary shrink-0" />
                          <span>{p.name}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground italic">
                      No pipeline linked yet. Click edit to assign one.
                    </p>
                  )}
                </div>

                {/* Footer stats */}
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                  <span className="flex items-center gap-1">
                    <UsersRound className="h-3.5 w-3.5" />
                    <span>{dept.member_count} {dept.member_count === 1 ? 'member' : 'members'}</span>
                  </span>
                  <Badge variant="outline" className="text-[10px] font-normal">
                    {dept.channels?.length || 0} active {dept.channels?.length === 1 ? 'number' : 'numbers'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle>
              {editingDept ? 'Edit Department' : 'Create Department'}
            </DialogTitle>
            <DialogDescription>
              Assign a dedicated WhatsApp number, color, and description to isolate workflows.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex flex-col min-h-0 flex-1">
            <div className="flex-1 overflow-y-auto space-y-4 py-2 pr-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dept-name">Department Name</Label>
                  <Input
                    id="dept-name"
                    placeholder="e.g. Sales, Customer Support, Billing"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Theme Color</Label>
                  <div className="flex items-center gap-2 pt-1.5">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setColor(c.value)}
                        className="relative flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 focus:outline-none"
                        style={{ backgroundColor: c.value }}
                        title={c.name}
                      >
                        {color === c.value && (
                          <Check className="h-4 w-4 text-white drop-shadow" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dept-desc">Description (Optional)</Label>
                <Textarea
                  id="dept-desc"
                  placeholder="Brief purpose of this department..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Link WhatsApp Phone Numbers</Label>
                  <div className="rounded-lg border border-border p-2 space-y-1 max-h-40 overflow-y-auto">
                    {availableChannels.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-2 text-center">
                        No WhatsApp numbers connected. Connect one under Channels → WhatsApp.
                      </p>
                    ) : (
                      availableChannels.map((ch) => {
                        const isSelected = selectedChannelIds.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => toggleChannel(ch.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded p-2 text-left text-xs transition-colors ${isSelected
                              ? 'bg-primary/10 text-foreground font-medium'
                              : 'hover:bg-muted text-muted-foreground'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${isSelected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-muted-foreground/40'
                                  }`}
                              >
                                {isSelected && <Check className="h-3 w-3" />}
                              </div>
                              <span className="truncate">{ch.channel_name}</span>
                            </div>
                            <span className="text-[10px] font-mono shrink-0">
                              {ch.display_phone_number || ch.phone_number_id}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Link Pipelines</Label>
                  <div className="rounded-lg border border-border p-2 space-y-1 max-h-40 overflow-y-auto">
                    {availablePipelines.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-2 text-center">
                        No pipelines found yet. Create a pipeline first under Pipelines.
                      </p>
                    ) : (
                      availablePipelines.map((pip) => {
                        const isSelected = selectedPipelineIds.includes(pip.id);
                        const otherDept =
                          pip.department_id && pip.department_id !== editingDept?.id
                            ? departments.find((d) => d.id === pip.department_id)
                            : null;
                        return (
                          <button
                            key={pip.id}
                            type="button"
                            onClick={() => togglePipeline(pip.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded p-2 text-left text-xs transition-colors ${isSelected
                              ? 'bg-primary/10 text-foreground font-medium'
                              : 'hover:bg-muted text-muted-foreground'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${isSelected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-muted-foreground/40'
                                  }`}
                              >
                                {isSelected && <Check className="h-3 w-3" />}
                              </div>
                              <GitBranch className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span className="truncate">{pip.name}</span>
                            </div>
                            {otherDept && (
                              <span className="text-[10px] text-amber-400 shrink-0">
                                Assigned: {otherDept.name}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Each department uses its own dedicated pipeline(s).
                  </p>
                </div>
              </div>
            </div>

            <DialogFooter className="shrink-0 pt-3 border-t border-border/40">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : null}
                <span>{editingDept ? 'Save Changes' : 'Create Department'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Department?</DialogTitle>
            <DialogDescription>
              Any linked WhatsApp numbers, flows, and conversations will safely unassign and return to Global status.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              <span>Delete</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
