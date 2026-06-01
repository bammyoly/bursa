import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ethers } from 'ethers';
import { getGasOverrides } from '../../../utils/gas';

const short = (hex) => hex ? `${hex.slice(0, 6)}...${hex.slice(-4)}` : '';
const getStudentCache = (schoolId) => { try { return JSON.parse(localStorage.getItem(`sp_students_${schoolId}`) || '{}'); } catch { return {}; } };
const saveStudentCache = (schoolId, map) => localStorage.setItem(`sp_students_${schoolId}`, JSON.stringify(map));
const cacheName = (entry) => (entry?.name ?? entry ?? '');
const cacheCode = (entry) => (entry?.code ?? entry ?? '');

const inputCls = `w-full bg-[#0D0D14] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/50 transition-all`;

const Students = () => {
  const { schoolId, schoolContract } = useOutletContext();
  const [students, setStudents] = useState([]);
  const [stuCache, setStuCache] = useState({});
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [fb, setFb] = useState({ type: '', msg: '' });
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newWallet, setNewWallet] = useState('');
  const [editId, setEditId] = useState(null);
  const [editWallet, setEditWallet] = useState('');
  const [search, setSearch] = useState('');

  const flash = (type, msg) => { setFb({ type, msg }); setTimeout(() => setFb({ type: '', msg: '' }), 4000); };

  const loadStudents = useCallback(async () => {
    if (!schoolContract) return;
    setFetching(true);
    try {
      const cache = getStudentCache(schoolId);
      setStuCache(cache);
      const ids = await schoolContract.getAllStudentIds();
      const rows = await Promise.all(ids.map(async (id32) => {
        const s = await schoolContract.getStudent(id32);
        const entry = cache[id32];
        return { id32, code: cacheCode(entry) || short(id32), name: cacheName(entry) || '', parentWallet: s.parentWallet, isActive: s.isActive };
      }));
      setStudents(rows);
    } catch (e) { flash('error', e.message); } finally { setFetching(false); }
  }, [schoolContract, schoolId]);

  useEffect(() => { loadStudents(); }, [loadStudents]);

  const handleUpdateWallet = async (id32) => {
    if (!ethers.isAddress(editWallet)) return flash('error', 'Invalid address');
    setLoading(true);
    try {
      const tx = await schoolContract.updateParentWallet(id32, editWallet.trim(), await getGasOverrides(schoolContract.runner.provider));
      await tx.wait();
      setEditId(null); flash('success', 'Wallet updated'); loadStudents();
    } catch (e) { flash('error', e.reason ?? e.message); } finally { setLoading(false); }
  };

  const handleAdd = async () => {
    if (!newCode.trim() || !newName.trim() || !ethers.isAddress(newWallet)) return flash('error', 'Check inputs');
    setLoading(true);
    try {
      const id32 = ethers.keccak256(ethers.toUtf8Bytes(newCode.trim()));
      const tx = await schoolContract.addStudent(id32, newWallet.trim(), await getGasOverrides(schoolContract.runner.provider));
      await tx.wait();
      const cache = { ...stuCache, [id32]: { code: newCode.trim(), name: newName.trim() } };
      saveStudentCache(schoolId, cache);
      setStuCache(cache); setNewCode(''); setNewName(''); setNewWallet('');
      flash('success', 'Student added'); loadStudents();
    } catch (e) { flash('error', e.reason ?? e.message); } finally { setLoading(false); }
  };

  const filtered = students.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.code.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="min-h-screen bg-[#0A0A0A] px-6 py-12">
      <div className="max-w-5xl mx-auto space-y-8">
        
        <div>
          <h1 className="text-3xl font-bold text-white">Student Registry</h1>
          <p className="text-sm text-gray-500 mt-2">Manage student profiles and parent wallet associations.</p>
        </div>

        {/* Add Section */}
        <div className="bg-[#0D0D14]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8">
          <h2 className="text-white font-bold mb-6">Register New Student</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <input className={inputCls} placeholder="Name" value={newName} onChange={e => setNewName(e.target.value)} />
            <input className={inputCls} placeholder="Code" value={newCode} onChange={e => setNewCode(e.target.value)} />
            <input className={inputCls} placeholder="Parent Wallet Address" value={newWallet} onChange={e => setNewWallet(e.target.value)} />
          </div>
          <button onClick={handleAdd} className="px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white text-sm font-bold rounded-xl transition-all">Add Student</button>
        </div>

        {/* Table Section */}
        <div className="bg-[#0D0D14]/80 backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden">
          <div className="p-6 border-b border-white/10 flex justify-between items-center">
            <h2 className="font-bold text-white">Registered Students ({students.length})</h2>
            <input className="bg-[#0A0A0A] border border-white/10 rounded-xl px-4 py-2 text-sm text-white" placeholder="Search..." onChange={e => setSearch(e.target.value)} />
          </div>

          <div className="w-full">
            <div className="grid grid-cols-4 gap-4 px-6 py-4 text-[10px] uppercase tracking-widest text-gray-500 font-bold border-b border-white/10">
              <div>Student / Code</div>
              <div>Parent Wallet</div>
              <div>Status</div>
              <div className="text-right">Actions</div>
            </div>

            {filtered.map(s => (
              <div key={s.id32}>
                <div className="grid grid-cols-4 gap-4 px-6 py-4 items-center border-b border-white/5 hover:bg-white/[0.02]">
                  <div>
                    <p className="text-white font-bold text-sm">{s.name}</p>
                    <p className="text-xs text-gray-500 font-mono">{s.code}</p>
                  </div>
                  <div className="font-mono text-sm text-gray-400">{short(s.parentWallet)}</div>
                  <div>
                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${s.isActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-gray-500'}`}>
                      {s.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => { setEditId(s.id32); setEditWallet(s.parentWallet); }} className="p-2 hover:bg-white/10 rounded-lg text-gray-400">✏️</button>
                    <button className="p-2 hover:bg-red-500/10 rounded-lg text-red-400">🗑️</button>
                  </div>
                </div>

                {/* Edit Drawer */}
                {editId === s.id32 && (
                  <div className="px-6 py-4 bg-purple-500/5 border-b border-purple-500/20 flex gap-4">
                    <input className={inputCls} value={editWallet} onChange={e => setEditWallet(e.target.value)} />
                    <button onClick={() => handleUpdateWallet(s.id32)} className="px-4 py-2 bg-purple-600 rounded-lg text-white font-bold text-xs">Save</button>
                    <button onClick={() => setEditId(null)} className="px-4 py-2 bg-white/10 rounded-lg text-white font-bold text-xs">Cancel</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Students;