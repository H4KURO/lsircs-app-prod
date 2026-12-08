// app/src/CRMView.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import {
  Box,
  Paper,
  Typography,
  CircularProgress,
  Alert,
  Button,
  TextField,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Radio,
  IconButton,
  Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import LinkIcon from '@mui/icons-material/Link';
import MergeIcon from '@mui/icons-material/MergeType';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import { CustomerDetailModal } from './CustomerDetailModal';
import { FileImportDialog } from './FileImportDialog';

const API_URL = '/api';

const STATUS_OPTIONS = ['すべて', 'Lead', '商談中', '契約済み', 'フォローアップ', '見送り'];

// Simple edit distance for fuzzy duplicate detection
function normalize(s) { return (s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function editDistance(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}
function similarity(a, b) {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return 0;
  return 1 - editDistance(na, nb) / Math.max(na.length, nb.length);
}

const CUSTOMER_COLUMN_GUIDE_CRM = (
  <>
    顧客コード（ID用・推奨）/ 名前（必須）/ 名前（カナ）/ メールアドレス / 電話番号<br />
    国 / 地域 / 担当者 / ステータス / メモ
  </>
);

function CustomerSheetsImportDialog({ open, onClose, onImported }) {
  return (
    <FileImportDialog
      open={open}
      onClose={onClose}
      onImported={onImported}
      title="Excel / CSV インポート（顧客 / オーナー）"
      apiEndpoint={`${API_URL}/ImportCustomersFromFile`}
      columnGuide={CUSTOMER_COLUMN_GUIDE_CRM}
    />
  );
}

function MergeDialog({ open, customers, onClose, onMerged }) {
  const [step, setStep] = useState('select'); // 'select' | 'confirm'
  const [primaryId, setPrimaryId] = useState('');
  const [secondaryId, setSecondaryId] = useState('');
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState('');

  // Find similar pairs
  const pairs = useMemo(() => {
    const result = [];
    for (let i = 0; i < customers.length; i++) {
      for (let j = i + 1; j < customers.length; j++) {
        const score = similarity(customers[i].name, customers[j].name);
        if (score >= 0.7) result.push({ a: customers[i], b: customers[j], score });
      }
    }
    return result.sort((x, y) => y.score - x.score).slice(0, 20);
  }, [customers]);

  const handleMerge = async () => {
    if (!primaryId || !secondaryId) return;
    setMerging(true);
    setError('');
    try {
      await axios.post(`${API_URL}/MergeCustomers`, { primaryId, secondaryId });
      onMerged();
      handleClose();
    } catch (e) {
      setError(e.response?.data || e.message);
    } finally {
      setMerging(false);
    }
  };

  const handleClose = () => {
    setStep('select');
    setPrimaryId('');
    setSecondaryId('');
    setError('');
    onClose();
  };

  const primary = customers.find(c => c.id === primaryId);
  const secondary = customers.find(c => c.id === secondaryId);

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>名寄せ（顧客統合）</DialogTitle>
      <DialogContent dividers>
        {step === 'select' && (
          <>
            {pairs.length === 0 ? (
              <Typography color="text.secondary">類似名の顧客は見つかりませんでした。</Typography>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  名前が似ている顧客ペアが見つかりました。統合するペアを選択し、残す方（primary）を選んでください。
                </Typography>
                <List dense>
                  {pairs.map(({ a, b, score }, i) => (
                    <ListItem key={i} disablePadding divider>
                      <ListItemButton
                        onClick={() => { setPrimaryId(a.id); setSecondaryId(b.id); setStep('confirm'); }}
                        sx={{ flexDirection: 'column', alignItems: 'flex-start', py: 1.5 }}
                      >
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', width: '100%' }}>
                          <Typography variant="body2" fontWeight={600}>{a.name}</Typography>
                          <Typography variant="caption" color="text.secondary">←→</Typography>
                          <Typography variant="body2" fontWeight={600}>{b.name}</Typography>
                          <Chip label={`${Math.round(score * 100)}%`} size="small" color="warning" sx={{ ml: 'auto' }} />
                        </Box>
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              </>
            )}
          </>
        )}
        {step === 'confirm' && primary && secondary && (
          <Box>
            <Typography variant="body2" sx={{ mb: 2 }}>
              どちらを残しますか？残さない方のデータは統合されて削除されます。
            </Typography>
            {[primary, secondary].map(c => (
              <Paper
                key={c.id}
                variant="outlined"
                sx={{ p: 1.5, mb: 1, cursor: 'pointer', borderColor: primaryId === c.id ? 'primary.main' : 'divider', borderWidth: primaryId === c.id ? 2 : 1 }}
                onClick={() => { setPrimaryId(c.id); setSecondaryId(c.id === primary.id ? secondary.id : primary.id); }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Radio checked={primaryId === c.id} size="small" />
                  <Box>
                    <Typography variant="body2" fontWeight={600}>{c.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {[c.phone, c.email, c.company].filter(Boolean).join(' / ') || '詳細なし'}
                    </Typography>
                  </Box>
                </Box>
              </Paper>
            ))}
            {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {step === 'confirm' && <Button onClick={() => setStep('select')}>戻る</Button>}
        <Button onClick={handleClose}>キャンセル</Button>
        {step === 'confirm' && (
          <Button variant="contained" color="error" onClick={handleMerge} disabled={merging}>
            {merging ? '統合中...' : '統合・削除'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

function getStatusColor(status) {
  switch (status) {
    case 'Lead':
      return 'info';
    case '商談中':
      return 'warning';
    case '契約済み':
      return 'success';
    case 'フォローアップ':
      return 'primary';
    case '見送り':
    default:
      return 'default';
  }
}

export function CRMView({ onNavigateToTask, onNavigateToBuyer, onNavigateToProperty }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('すべて');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [sheetsImportOpen, setSheetsImportOpen] = useState(false);
  const [tagFilter, setTagFilter] = useState('');
  const [bulkTagging, setBulkTagging] = useState(false);
  const [sortOrder, setSortOrder] = useState('none'); // 'none' | 'asc' | 'desc'
  // All properties (for customer → property lookup)
  const [allProperties, setAllProperties] = useState([]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [custRes, propRes] = await Promise.allSettled([
        axios.get(`${API_URL}/GetCustomers`),
        axios.get(`${API_URL}/GetProperties`),
      ]);
      setCustomers(custRes.status === 'fulfilled' ? (custRes.value.data || []) : []);
      if (propRes.status === 'fulfilled') {
        setAllProperties(propRes.value.data || []);
      }
      if (custRes.status === 'rejected') {
        const err = custRes.reason;
        setError(err.response?.data?.message || err.response?.data || err.message || '顧客データの取得に失敗しました');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // Derive property info per customer:
  // - Asia properties: match by linkedCustomerId === customer.id
  // - Hawaii properties: match by propertyName in customer.linkedPropertyNames
  const getPropertyInfo = useCallback((customer) => {
    const names = new Set(customer.linkedPropertyNames || []);
    const matched = allProperties.filter((p) =>
      p.linkedCustomerId === customer.id ||
      (p.propertyName && names.has(p.propertyName))
    );
    const count = matched.length;
    const types = [...new Set(matched.map((p) => p.managementType).filter(Boolean))];
    return { count, types };
  }, [allProperties]);

  // All distinct tags across all customers
  const allTags = useMemo(() => {
    const s = new Set();
    customers.forEach((c) => (c.tags || []).forEach((t) => s.add(t)));
    return [...s].sort();
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    let result = customers;

    if (statusFilter !== 'すべて') {
      result = result.filter((c) => c.status === statusFilter);
    }

    if (tagFilter) {
      result = result.filter((c) => (c.tags || []).includes(tagFilter));
    }

    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      result = result.filter(
        (c) =>
          (c.name ?? '').toLowerCase().includes(q) ||
          (c.email ?? '').toLowerCase().includes(q) ||
          (c.company ?? '').toLowerCase().includes(q) ||
          (c.phone ?? '').toLowerCase().includes(q),
      );
    }

    if (sortOrder === 'asc') {
      result = [...result].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'en'));
    } else if (sortOrder === 'desc') {
      result = [...result].sort((a, b) => (b.name ?? '').localeCompare(a.name ?? '', 'en'));
    }

    return result;
  }, [customers, statusFilter, tagFilter, searchText, sortOrder]);

  // Bulk-add "HI" tag to all customers that don't have it
  const handleBulkHiTag = async () => {
    const targets = customers.filter((c) => !(c.tags || []).includes('HI'));
    if (targets.length === 0) { alert('全員すでにHIタグが付いています。'); return; }
    if (!window.confirm(`${targets.length}名にHIタグを付与しますか？`)) return;
    setBulkTagging(true);
    try {
      await Promise.all(
        targets.map((c) =>
          axios.post(`${API_URL}/UpdateCustomer`, {
            id: c.id,
            tags: [...new Set([...(c.tags || []), 'HI'])],
          })
        )
      );
      await fetchCustomers();
    } catch (e) {
      alert('一括付与に失敗しました: ' + (e.response?.data || e.message));
    } finally {
      setBulkTagging(false);
    }
  };

  const handleRowClick = (customer) => {
    setSelectedCustomer(customer);
    setModalOpen(true);
  };

  const handleNewCustomer = () => {
    setSelectedCustomer(null);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setSelectedCustomer(null);
  };

  const handleSaved = () => {
    fetchCustomers();
  };

  const handleDeleted = () => {
    fetchCustomers();
  };

  return (
    <Box sx={{ mt: 2 }}>
      {/* ヘッダー */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, gap: 1 }}>
        <Typography variant="h5" fontWeight={700}>
          顧客管理 (CRM)
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="outlined"
          onClick={handleBulkHiTag}
          disabled={bulkTagging}
        >
          {bulkTagging ? '付与中...' : 'HIタグを全員に付与'}
        </Button>
        <Button
          variant="outlined"
          startIcon={<CloudUploadIcon />}
          onClick={() => setSheetsImportOpen(true)}
        >
          SHEETSからインポート
        </Button>
        <Button
          variant="outlined"
          startIcon={<MergeIcon />}
          onClick={() => setMergeOpen(true)}
        >
          名寄せ
        </Button>
        <Button
          variant="contained"
          startIcon={<PersonAddIcon />}
          onClick={handleNewCustomer}
        >
          新規顧客追加
        </Button>
      </Box>

      <Paper elevation={2} sx={{ p: 2 }}>
        {/* 検索バー */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
          <TextField
            placeholder="氏名・メール・会社・電話で検索..."
            size="small"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={{ width: 300 }}
          />
          <Typography variant="body2" color="text.secondary">
            {filteredCustomers.length} 件
          </Typography>
        </Box>

        {/* ステータスフィルター */}
        <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
          {STATUS_OPTIONS.map((s) => (
            <Chip
              key={s}
              label={s}
              onClick={() => setStatusFilter(s)}
              color={statusFilter === s ? 'primary' : 'default'}
              variant={statusFilter === s ? 'filled' : 'outlined'}
              size="small"
              sx={{ cursor: 'pointer' }}
            />
          ))}
        </Box>

        {/* タグフィルター */}
        {allTags.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">タグ:</Typography>
            <Chip
              label="すべて"
              size="small"
              variant={tagFilter === '' ? 'filled' : 'outlined'}
              onClick={() => setTagFilter('')}
              sx={{ cursor: 'pointer' }}
            />
            {allTags.map((tag) => (
              <Chip
                key={tag}
                label={tag}
                size="small"
                color={tag === 'HI' ? 'info' : tag === 'ASIA' ? 'success' : 'default'}
                variant={tagFilter === tag ? 'filled' : 'outlined'}
                onClick={() => setTagFilter(tag === tagFilter ? '' : tag)}
                sx={{ cursor: 'pointer' }}
              />
            ))}
          </Box>
        )}

        {/* エラー表示 */}
        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            action={
              <Button size="small" onClick={fetchCustomers}>
                再試行
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {/* ローディング */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer sx={{ maxHeight: 'calc(100vh - 340px)' }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      氏名
                      <Tooltip title={sortOrder === 'asc' ? 'Z→A に並び替え' : sortOrder === 'desc' ? '並び替えを解除' : 'A→Z に並び替え'}>
                        <IconButton size="small" onClick={() => setSortOrder(s => s === 'none' ? 'asc' : s === 'asc' ? 'desc' : 'none')} sx={{ p: 0.3 }}>
                          {sortOrder === 'asc' ? <ArrowUpwardIcon sx={{ fontSize: 14 }} /> : sortOrder === 'desc' ? <ArrowDownwardIcon sx={{ fontSize: 14 }} /> : <SwapVertIcon sx={{ fontSize: 14, opacity: 0.4 }} />}
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>タグ</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>ステータス</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>担当者</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>所有物件数</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>管理形態</TableCell>
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>BL連携</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCustomers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ color: 'text.secondary', py: 4 }}>
                      {searchText || statusFilter !== 'すべて'
                        ? '該当する顧客が見つかりません'
                        : '顧客データがありません'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCustomers.map((customer) => {
                    const { count, types } = getPropertyInfo(customer);
                    const links = customer.buyerLinks ?? (customer.buyerLink ? [customer.buyerLink] : []);
                    return (
                      <TableRow
                        key={customer.id}
                        hover
                        sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }}
                        onClick={() => handleRowClick(customer)}
                      >
                        <TableCell sx={{ fontWeight: 500 }}>{customer.name}</TableCell>
                        <TableCell>
                          {customer.tags && customer.tags.length > 0 ? (
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              {customer.tags.map((tag) => (
                                <Chip
                                  key={tag}
                                  label={tag}
                                  size="small"
                                  color={tag === 'HI' ? 'info' : tag === 'ASIA' ? 'success' : 'default'}
                                />
                              ))}
                            </Box>
                          ) : (
                            <Typography sx={{ color: 'text.disabled', fontSize: '0.8rem' }}>—</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={customer.status}
                            color={getStatusColor(customer.status)}
                            size="small"
                          />
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
                          {customer.assignedTo || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          {count > 0
                            ? <Chip label={`${count}件`} size="small" variant="outlined" />
                            : <Typography sx={{ color: 'text.disabled', fontSize: '0.8rem' }}>—</Typography>}
                        </TableCell>
                        <TableCell>
                          {types.length > 0 ? (
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              {types.map((t) => {
                                const colorMap = { PM: 'default', 'PCS A': 'success', 'PCS B': 'warning' };
                                return <Chip key={t} label={t} size="small" color={colorMap[t] || 'default'} />;
                              })}
                            </Box>
                          ) : (
                            <Typography sx={{ color: 'text.disabled', fontSize: '0.8rem' }}>—</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {links.length === 0
                            ? <Typography sx={{ color: 'text.disabled', fontSize: '0.8rem' }}>—</Typography>
                            : (
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                {links.map((lnk, i) => (
                                  <Chip
                                    key={i}
                                    icon={<LinkIcon sx={{ fontSize: '0.8rem !important' }} />}
                                    label={lnk.displayName}
                                    size="small"
                                    color="info"
                                    variant="outlined"
                                    sx={{ fontSize: '0.7rem', maxWidth: 150 }}
                                  />
                                ))}
                              </Box>
                            )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* 顧客詳細モーダル */}
      <CustomerDetailModal
        open={modalOpen}
        onClose={handleModalClose}
        customer={selectedCustomer}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
        onNavigateToTask={onNavigateToTask}
        onNavigateToBuyer={onNavigateToBuyer}
        onNavigateToProperty={onNavigateToProperty}
      />
      <MergeDialog
        open={mergeOpen}
        customers={customers}
        onClose={() => setMergeOpen(false)}
        onMerged={fetchCustomers}
      />
      <CustomerSheetsImportDialog
        open={sheetsImportOpen}
        onClose={() => setSheetsImportOpen(false)}
        onImported={fetchCustomers}
      />
    </Box>
  );
}

export default CRMView;
