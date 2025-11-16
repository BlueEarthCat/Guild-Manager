const storage = require('../storage');

(async () => {
  try {
    storage.initStorage(['매화검수','프리스트','주술사','뱀파이어헌터','리퍼']);
    console.log('Initialized storage');

    const res = await storage.addMember({ member: { ign: 'storage_test', main_char: 'MC', start_date: '2021-01-02', play_days: 5, play_hours: 4, guild_role: '테스트', notes:'' }, jobs: [{ job_name: '프리스트', nickname: 'heal', power: 1000 }] });
    console.log('Added member', res);

    let members = await storage.getMembers();
    console.log('Members after add', members);

    await storage.updateMember({ id: members[0].id, member: { ign: 'storage_test2', main_char: 'MC', start_date: '2021-01-02', play_days: 6, play_hours: 1, guild_role: '테스트', notes:'updated' }, jobs: [{ job_name: '리퍼', nickname: 'rip', power: 500 }] });
    members = await storage.getMembers();
    console.log('Members after update', members);

    await storage.deleteMember(members[0].id);
    members = await storage.getMembers();
    console.log('Members after delete', members);

    console.log('ALL GOOD');
  } catch (err) {
    console.error('ERR', err);
  }
})();
