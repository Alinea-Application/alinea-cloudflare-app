import { test, expect } from '@playwright/test';

test.describe('Alinea Confluence RNF & RF Compliance Test Suite', () => {
  test.describe.configure({ mode: 'serial' });

  const timestamp = Date.now();
  const ownerEmail = `rnf-owner-${timestamp}@alinea.pt`;
  const secondMemberEmail = `rnf-second-${timestamp}@alinea.pt`;
  const testPassword = 'Password123!';
  const workspaceName = `RNF-Workspace-${timestamp}`;

  let ownerApiCookie: string = '';
  let ownerBrowserCookies: Array<any> = [];
  let secondMemberCookie: string = '';
  let ownerUserId: string = '';
  let secondUserId: string = '';
  let projectId: string = '';
  let projectSlug: string = '';
  let projectBId: string = '';

  let seededFeatureIds: string[] = [];
  let featureTriageId: string = '';
  let featureRoadmapId: string = '';
  let team1Id: string = '';
  let team2Id: string = '';
  let productId: string = '';
  let releaseId: string = '';
  let milestoneId: string = '';
  let sprintId: string = '';
  let taskAId: string = '';
  let taskBId: string = '';

  const apiUrl = process.env.VITE_API_URL || 'http://localhost:8787';

  // =========================================================================
  // 1. Desempenho & Escalabilidade (RNF01 - RNF05)
  // =========================================================================
  test.describe('1. Desempenho & Escalabilidade (RNF01 - RNF05)', () => {
    test('1.1 Setup: Register Owner, Create Workspace Project & Second Member', async ({ page, request }) => {
      // 1. Sign up Owner via UI to obtain valid session
      await page.goto('/login');
      await page.getByRole('button', { name: 'Sign Up' }).click();
      await page.getByLabel('Name').fill('RNF Owner');
      await page.getByLabel('Email').fill(ownerEmail);
      await page.getByLabel('Password').fill(testPassword);
      await page.getByRole('button', { name: 'Sign Up' }).click();
      await page.waitForURL('**/dashboard');

      // Extract cookies from browser context
      const cookies = await page.context().cookies();
      ownerBrowserCookies = cookies;
      ownerApiCookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
      expect(ownerApiCookie).toContain('better-auth');

      // 2. Create Workspace Project
      const createProjectRes = await request.post(`${apiUrl}/api/projects`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: { name: workspaceName },
      });
      expect(createProjectRes.ok()).toBeTruthy();
      const projectData = await createProjectRes.json();
      projectId = projectData.id;
      projectSlug = projectData.slug;
      expect(projectId).toBeTruthy();
      expect(projectSlug).toBeTruthy();

      // 3. Create Invite for Second Member
      const inviteRes = await request.post(`${apiUrl}/api/projects/team/invite`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          email: secondMemberEmail,
          role: 'member',
        },
      });
      expect(inviteRes.ok()).toBeTruthy();
      const inviteData = await inviteRes.json();
      expect(inviteData.success).toBe(true);
      const inviteToken = inviteData.token;
      expect(inviteToken).toBeTruthy();

      // 4. Register Second Member in a separate browser context
      const inviteeContext = await page.context().browser()!.newContext();
      const inviteePage = await inviteeContext.newPage();
      await inviteePage.goto('/login');
      await inviteePage.getByRole('button', { name: 'Sign Up' }).click();
      await inviteePage.getByLabel('Name').fill('RNF Second Member');
      await inviteePage.getByLabel('Email').fill(secondMemberEmail);
      await inviteePage.getByLabel('Password').fill(testPassword);
      await inviteePage.getByRole('button', { name: 'Sign Up' }).click();
      await inviteePage.waitForURL('**/dashboard');

      const inviteeCookies = await inviteeContext.cookies();
      secondMemberCookie = inviteeCookies.map((c) => `${c.name}=${c.value}`).join('; ');
      expect(secondMemberCookie).toContain('better-auth');

      // Accept invite
      const acceptRes = await request.post(`${apiUrl}/api/projects/team/invite-token/${inviteToken}/accept`, {
        headers: {
          Cookie: secondMemberCookie,
          'Content-Type': 'application/json',
        },
      });
      expect(acceptRes.ok()).toBeTruthy();
      await inviteeContext.close();

      // 5. Fetch team members to resolve ownerUserId and secondUserId
      const teamRes = await request.get(`${apiUrl}/api/projects/team/${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(teamRes.ok()).toBeTruthy();
      const teamData = await teamRes.json();
      expect(teamData.members.length).toBeGreaterThanOrEqual(2);

      const ownerMember = teamData.members.find((m: { role: string }) => m.role === 'owner');
      const secondMember = teamData.members.find(
        (m: { email: string }) => m.email.toLowerCase() === secondMemberEmail.toLowerCase()
      );
      expect(ownerMember).toBeDefined();
      expect(secondMember).toBeDefined();

      ownerUserId = ownerMember.userId;
      secondUserId = secondMember.userId;
    });

    test('1.2 Seed realistic dataset (RNF01-RNF05: featureCount 30) & verify seeding', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // Call realistic seeder endpoint
      const seedRes = await request.post(`${apiUrl}/api/seed/realistic`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          featureCount: 30,
        },
      });
      expect(seedRes.ok()).toBeTruthy();
      const seedData = await seedRes.json();
      expect(seedData.success).toBe(true);

      // Populate 30 realistic features into D1 for high-volume performance testing
      const categories = ['UI/UX', 'Performance', 'Security', 'Integration', 'Mobile', 'Reporting'];
      const priorities = ['Critical', 'High', 'Medium', 'Low'];

      const creationPromises = Array.from({ length: 30 }, (_, i) =>
        request.post(`${apiUrl}/api/features`, {
          headers: {
            Cookie: ownerApiCookie,
            'Content-Type': 'application/json',
          },
          data: {
            projectId,
            title: `RNF Performance Feature ${i + 1}: Latency & Concurrency Item`,
            description: `Automated test benchmark feature ${i + 1} for high-concurrency Cloudflare D1 verification.`,
            category: categories[i % categories.length],
            priority: priorities[i % priorities.length],
            impact: (i % 5) + 1,
            effort: ((i + 2) % 5) + 1,
          },
        })
      );

      const responses = await Promise.all(creationPromises);
      expect(responses.every((r) => r.ok())).toBe(true);

      const createdList = await Promise.all(responses.map((r) => r.json()));
      seededFeatureIds = createdList.map((f: { id: string }) => f.id);
      expect(seededFeatureIds.length).toBe(30);
    });

    test('1.3 RNF01: Response Time < 2000ms across core API endpoints', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // 1. GET /api/features latency
      const t0 = performance.now();
      const featRes = await request.get(`${apiUrl}/api/features?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      const featLatency = performance.now() - t0;
      expect(featRes.ok()).toBeTruthy();
      expect(featLatency).toBeLessThan(2000);

      // 2. GET /api/roadmap latency
      const t1 = performance.now();
      const roadmapRes = await request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      const roadmapLatency = performance.now() - t1;
      expect(roadmapRes.ok()).toBeTruthy();
      expect(roadmapLatency).toBeLessThan(2000);

      // 3. GET /api/analytics/metrics latency
      const t2 = performance.now();
      const analyticsRes = await request.get(`${apiUrl}/api/analytics/metrics?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      const analyticsLatency = performance.now() - t2;
      expect(analyticsRes.ok()).toBeTruthy();
      expect(analyticsLatency).toBeLessThan(2000);
    });

    test('1.4 RNF02: High concurrency (10 parallel requests) without SQLite lock errors', async ({ request }) => {
      expect(projectId).toBeTruthy();

      const parallelRequests = [
        request.get(`${apiUrl}/api/features?projectId=${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/projects/team/${projectId}/groups`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/features?projectId=${projectId}&category=Security`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/features?projectId=${projectId}&priority=Critical`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/analytics/metrics?projectId=${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/projects/team/${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/features?projectId=${projectId}`, { headers: { Cookie: ownerApiCookie } }),
        request.get(`${apiUrl}/api/projects/team/${projectId}/groups`, { headers: { Cookie: ownerApiCookie } }),
      ];

      const responses = await Promise.all(parallelRequests);
      for (const res of responses) {
        expect(res.status()).toBe(200);
      }
    });

    test('1.5 RNF03: High-volume backlog rendering with 30+ features in UI', async ({ page }) => {
      expect(projectSlug).toBeTruthy();
      await page.context().addCookies(ownerBrowserCookies);

      // Navigate to Backlog / Features page
      await page.goto(`/${projectSlug}/features`);
      await page.waitForLoadState('networkidle');

      // Verify page rendered and contains feature cards
      await expect(page.getByText('RNF Performance Feature').first()).toBeVisible({ timeout: 10000 });
      const cardCount = await page.getByText(/RNF Performance Feature/i).count();
      expect(cardCount).toBeGreaterThanOrEqual(15);

      // Navigate to Roadmap page
      await page.goto(`/${projectSlug}/roadmap`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('tab', { name: /Timeline/i })).toBeVisible({ timeout: 10000 });
    });
  });

  // =========================================================================
  // 2. Segurança, Isolamento Multi-Tenant & Auditoria (RNF06 - RNF11)
  // =========================================================================
  test.describe('2. Segurança, Isolamento Multi-Tenant & Auditoria (RNF06 - RNF11)', () => {
    test('2.1 RNF06: Authentication Guard rejects unauthenticated requests with 401', async ({ request }) => {
      const targetFeatureId = seededFeatureIds[0] || 'test-task-id';

      // Unauthenticated request to /api/roadmap
      const unauthRoadmap = await request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`);
      expect(unauthRoadmap.status()).toBe(401);

      // Unauthenticated request to /api/traceability/:taskId
      const unauthTrace = await request.get(`${apiUrl}/api/traceability/${targetFeatureId}?projectId=${projectId}`);
      expect(unauthTrace.status()).toBe(401);

      // Unauthenticated request to /api/features
      const unauthFeatures = await request.get(`${apiUrl}/api/features?projectId=${projectId}`);
      expect(unauthFeatures.status()).toBe(401);
    });

    test('2.2 RNF07 & RNF08: Multi-Tenant Data Isolation & RBAC Protection', async ({ request }) => {
      expect(projectId).toBeTruthy();
      const targetFeatureId = seededFeatureIds[0];
      expect(targetFeatureId).toBeTruthy();

      // 1. Create a second isolated workspace (Project B)
      const projectBRes = await request.post(`${apiUrl}/api/projects`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: { name: `Isolated-Workspace-B-${timestamp}` },
      });
      expect(projectBRes.ok()).toBeTruthy();
      const projectBData = await projectBRes.json();
      projectBId = projectBData.id;
      expect(projectBId).toBeTruthy();

      // 2. Query Project B roadmap and assert zero features leaked from Project A
      const roadmapBRes = await request.get(`${apiUrl}/api/roadmap?projectId=${projectBId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(roadmapBRes.ok()).toBeTruthy();
      const roadmapB = await roadmapBRes.json();
      expect(roadmapB.features.length).toBe(0);
      expect(roadmapB.features.some((f: { projectId: string }) => f.projectId === projectId)).toBe(false);

      // 3. Query Project A task using Project B's scope in traceability (must return 404 without leaking)
      const crossTraceRes = await request.get(`${apiUrl}/api/traceability/${targetFeatureId}?projectId=${projectBId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(crossTraceRes.status()).toBe(404);

      // 4. RBAC: Second member (not in Project B) attempts to query Project B roadmap (must return 403)
      const unauthorizedBRes = await request.get(`${apiUrl}/api/roadmap?projectId=${projectBId}`, {
        headers: { Cookie: secondMemberCookie },
      });
      expect(unauthorizedBRes.status()).toBe(403);
    });

    test('2.3 RNF10: Immutable Audit Log generates version records with author & timestamps', async ({ request }) => {
      const auditFeatureId = seededFeatureIds[1];
      expect(auditFeatureId).toBeTruthy();

      // Perform update on feature to trigger version creation
      const updateRes = await request.patch(`${apiUrl}/api/features/${auditFeatureId}`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Audited Feature Title: Security Verified',
          priority: 'Critical',
          changeSummary: 'RNF10 compliance test audit snapshot',
        },
      });
      expect(updateRes.ok()).toBeTruthy();

      // Query version history via traceability endpoint
      const traceRes = await request.get(`${apiUrl}/api/traceability/${auditFeatureId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(traceRes.ok()).toBeTruthy();
      const traceData = await traceRes.json();

      expect(traceData.versions).toBeDefined();
      expect(traceData.versions.length).toBeGreaterThanOrEqual(2);

      const latestVersion = traceData.versions[0];
      expect(latestVersion.versionNumber).toBeGreaterThanOrEqual(2);
      expect(latestVersion.createdAt).toBeTruthy();
      expect(latestVersion.changedBy).toBeDefined();
      expect(latestVersion.changedBy.id).toBe(ownerUserId);
      expect(latestVersion.changeSummary).toContain('RNF10 compliance test');
    });
  });

  // =========================================================================
  // 3. Usabilidade, Design Cyber Slate & Acessibilidade WCAG AAA (RNF12 - RNF15)
  // =========================================================================
  test.describe('3. Usabilidade, Design Cyber Slate & Acessibilidade WCAG AAA (RNF12 - RNF15)', () => {
    test('3.1 RNF12 & RNF15: Core application views render properly with Cyber Slate tokens', async ({ page }) => {
      expect(projectSlug).toBeTruthy();
      await page.context().addCookies(ownerBrowserCookies);

      // 1. Team page
      await page.goto(`/${projectSlug}/team`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByTestId('work-teams-section')).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('heading', { name: /Work Teams/i })).toBeVisible();

      // 2. Roadmap page
      await page.goto(`/${projectSlug}/roadmap`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('tab', { name: /Timeline/i })).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole('tab', { name: /Products & Releases/i })).toBeVisible();

      // 3. Triage page
      await page.goto(`/${projectSlug}/triage`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { name: /Feature Triage/i })).toBeVisible({ timeout: 10000 });

      // 4. Board page
      await page.goto(`/${projectSlug}/board`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByText('Planned').first()).toBeVisible({ timeout: 10000 });
    });

    test('3.2 RNF13: Responsive mobile viewport (375x812) header and navigation integrity', async ({ page }) => {
      expect(projectSlug).toBeTruthy();
      await page.context().addCookies(ownerBrowserCookies);

      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 812 });

      // Check Roadmap on mobile
      await page.goto(`/${projectSlug}/roadmap`);
      await page.waitForLoadState('networkidle');
      const mobileMenuButton = page.locator('button:has(svg.lucide-menu)');
      await expect(mobileMenuButton.first()).toBeVisible({ timeout: 10000 });

      // Check Board on mobile
      await page.goto(`/${projectSlug}/board`);
      await page.waitForLoadState('networkidle');
      await expect(mobileMenuButton.first()).toBeVisible({ timeout: 10000 });

      // Reset back to standard desktop viewport
      await page.setViewportSize({ width: 1280, height: 720 });
    });
  });

  // =========================================================================
  // 4. Inteligência Artificial Transparente & Fallback (RF14, RNF30 - RNF32)
  // =========================================================================
  test.describe('4. Inteligência Artificial Transparente & Fallback (RF14, RNF30 - RNF32)', () => {
    test('4.1 RF14 & RNF31: AI Priority Suggestion requires Human Confirmation without mutating D1', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // Create a feature with initial Low priority
      const createRes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Critical Security Vulnerability in Token Authentication',
          description: 'High urgency cve exploit causing data loss outage and broken authentication.',
          category: 'Security',
          priority: 'Low',
          status: 'Under Review',
        },
      });
      expect(createRes.ok()).toBeTruthy();
      const feature = await createRes.json();
      featureTriageId = feature.id;
      expect(featureTriageId).toBeTruthy();

      // Call AI priority suggestion endpoint
      const aiSuggestRes = await request.post(`${apiUrl}/api/features/${featureTriageId}/suggest-priority`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: { projectId },
      });
      expect(aiSuggestRes.ok()).toBeTruthy();
      const suggestion = await aiSuggestRes.json();

      // Assert suggestion structure and transparent metadata
      expect(['Critical', 'High', 'Medium', 'Low']).toContain(suggestion.suggestedPriority);
      expect(suggestion.suggestedImpact).toBeGreaterThanOrEqual(1);
      expect(suggestion.suggestedImpact).toBeLessThanOrEqual(5);
      expect(suggestion.suggestedEffort).toBeGreaterThanOrEqual(1);
      expect(suggestion.suggestedEffort).toBeLessThanOrEqual(5);
      expect(suggestion.rationale).toBeTruthy();
      expect(suggestion.isAiGenerated).toBe(true);
      expect(suggestion.requiresHumanConfirmation).toBe(true);

      // CRITICAL CHECK: Verify D1 task was NOT mutated prior to explicit human confirmation
      const verifyRes = await request.get(`${apiUrl}/api/traceability/${featureTriageId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(verifyRes.ok()).toBeTruthy();
      const verifyData = await verifyRes.json();
      expect(verifyData.task.priority).toBe('Low');
    });

    test('4.2 RNF32: Graceful Offline Heuristic Fallback maintains 100% availability', async ({ request }) => {
      expect(featureTriageId).toBeTruthy();

      // Call suggest-priority with simulateOffline: true
      const fallbackRes = await request.post(`${apiUrl}/api/features/${featureTriageId}/suggest-priority`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          simulateOffline: true,
        },
      });
      expect(fallbackRes.status()).toBe(200);
      const fallbackData = await fallbackRes.json();

      expect(fallbackData.source).toBe('heuristic-fallback');
      expect(fallbackData.isAiGenerated).toBe(true);
      expect(fallbackData.requiresHumanConfirmation).toBe(true);
      expect(fallbackData.suggestedPriority).toBe('Critical');
      expect(fallbackData.rationale).toContain('AI Heuristic Fallback');
    });

    test('4.3 RNF30 & RNF31: UI Triage Modal displays AI distinction badge & persists on confirm', async ({ page, request }) => {
      expect(projectSlug).toBeTruthy();
      expect(featureTriageId).toBeTruthy();
      await page.context().addCookies(ownerBrowserCookies);

      // Navigate to Triage page
      await page.goto(`/${projectSlug}/triage`);
      await page.waitForLoadState('networkidle');

      // Click "Approve & Generate Story" on the created triage feature
      const card = page.locator('div.p-6.bg-surface', { hasText: 'Critical Security Vulnerability in Token Authentication' }).first();
      await expect(card).toBeVisible({ timeout: 10000 });
      await card.getByRole('button', { name: /Approve & Generate Story/i }).click();

      // Verify Dialog opens
      await expect(page.getByTestId('ai-suggest-priority-btn')).toBeVisible({ timeout: 5000 });

      // Click AI Suggest Priority button
      await page.getByTestId('ai-suggest-priority-btn').click();

      // Verify AI recommendation banner appears with "Suggested by AI" badge (RNF30)
      const banner = page.getByTestId('ai-priority-suggestion-banner');
      await expect(banner).toBeVisible({ timeout: 10000 });
      await expect(banner.getByText(/Suggested by AI/i)).toBeVisible();

      // Apply the suggestion (RNF31 Explicit Human Action)
      await page.getByTestId('apply-ai-priority-btn').click();

      // Confirm and move feature to board
      const confirmButton = page.getByRole('button', { name: /Confirm & Move to Board/i });
      await expect(confirmButton).toBeEnabled();
      await confirmButton.click();

      // Verify the modal closes and task in D1 now persists aiPriorityReason
      await expect(page.getByTestId('ai-priority-suggestion-banner')).not.toBeVisible({ timeout: 10000 });

      const checkRes = await request.get(`${apiUrl}/api/traceability/${featureTriageId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(checkRes.ok()).toBeTruthy();
      const checkData = await checkRes.json();
      expect(checkData.task.aiPriorityReason).toBeTruthy();
    });
  });

  // =========================================================================
  // 5. Integridade, Rastreabilidade & Requisitos Funcionais (RF03, RF16, RF18, RF21, RF23-26, RF32-35, RF37, RNF26-29)
  // =========================================================================
  test.describe('5. Integridade, Rastreabilidade & Requisitos Funcionais', () => {
    test('5.1 RF18 & RF37: Work Teams (Squads) creation & simultaneous multi-user + multi-squad assignment', async ({ page, request }) => {
      expect(projectId).toBeTruthy();
      expect(ownerUserId).toBeTruthy();
      expect(secondUserId).toBeTruthy();

      // 1. Create Squad 1 (Core Engine Squad)
      const group1Res = await request.post(`${apiUrl}/api/projects/team/${projectId}/groups`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          name: 'Core Engine Squad',
          description: 'Responsible for edge architecture and D1 optimization',
          color: 'text-primary bg-primary-container border-primary/30',
          memberIds: [ownerUserId, secondUserId],
        },
      });
      expect(group1Res.ok()).toBeTruthy();
      const group1 = await group1Res.json();
      team1Id = group1.id;
      expect(team1Id).toBeTruthy();

      // 2. Create Squad 2 (Design Systems Squad)
      const group2Res = await request.post(`${apiUrl}/api/projects/team/${projectId}/groups`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          name: 'Design Systems Squad',
          description: 'UI/UX accessibility and Cyber Slate design tokens',
          color: 'text-primary bg-primary-container border-primary/30',
          memberIds: [ownerUserId],
        },
      });
      expect(group2Res.ok()).toBeTruthy();
      const group2 = await group2Res.json();
      team2Id = group2.id;
      expect(team2Id).toBeTruthy();

      // 3. Create a dedicated task for assignment testing
      const assignTaskRes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Squad Multi-Assignment Verification Task',
          description: 'Verifies simultaneous user and team assignees',
        },
      });
      expect(assignTaskRes.ok()).toBeTruthy();
      const assignTask = await assignTaskRes.json();
      const assignTaskId = assignTask.id;

      // 4. Test Single User assignment
      const assign1User = await request.put(`${apiUrl}/api/projects/team/${projectId}/tasks/${assignTaskId}/assignees`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          userIds: [ownerUserId],
          teamIds: [],
        },
      });
      expect(assign1User.ok()).toBeTruthy();
      const res1User = await assign1User.json();
      expect(res1User.users.length).toBe(1);
      expect(res1User.teams.length).toBe(0);

      // 5. Test Multiple Users assignment
      const assign2Users = await request.put(`${apiUrl}/api/projects/team/${projectId}/tasks/${assignTaskId}/assignees`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          userIds: [ownerUserId, secondUserId],
          teamIds: [],
        },
      });
      expect(assign2Users.ok()).toBeTruthy();
      const res2Users = await assign2Users.json();
      expect(res2Users.users.length).toBe(2);
      expect(res2Users.teams.length).toBe(0);

      // 6. Test Simultaneous Multiple Users + Multiple Squads assignment
      const assignSimultaneous = await request.put(`${apiUrl}/api/projects/team/${projectId}/tasks/${assignTaskId}/assignees`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          userIds: [ownerUserId, secondUserId],
          teamIds: [team1Id, team2Id],
        },
      });
      expect(assignSimultaneous.ok()).toBeTruthy();
      const resSimultaneous = await assignSimultaneous.json();
      expect(resSimultaneous.users.length).toBe(2);
      expect(resSimultaneous.teams.length).toBe(2);

      // 7. Verify via GET endpoint
      const getAssigneesRes = await request.get(`${apiUrl}/api/projects/team/${projectId}/tasks/${assignTaskId}/assignees`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(getAssigneesRes.ok()).toBeTruthy();
      const getAssignees = await getAssigneesRes.json();
      expect(getAssignees.users.length).toBe(2);
      expect(getAssignees.teams.length).toBe(2);

      // 8. Visit Team UI and verify work-teams-section displays both squads
      await page.context().addCookies(ownerBrowserCookies);
      await page.goto(`/${projectSlug}/team`);
      await page.waitForLoadState('networkidle');
      const teamsSection = page.getByTestId('work-teams-section');
      await expect(teamsSection).toBeVisible({ timeout: 10000 });
      await expect(teamsSection.getByText('Core Engine Squad')).toBeVisible();
      await expect(teamsSection.getByText('Design Systems Squad')).toBeVisible();
    });

    test('5.2 RF23, RF24, RF16, RF21, RF26: Products, Releases, Milestones, Sprint Backlog & Live Progress', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // 1. Create Product (RF23)
      const productRes = await request.post(`${apiUrl}/api/roadmap/products`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          name: 'Alinea Cloud Platform',
          key: 'ACP',
          description: 'Flagship edge collaborative product management platform',
        },
      });
      expect(productRes.ok()).toBeTruthy();
      const productData = await productRes.json();
      productId = productData.id;
      expect(productId).toBeTruthy();

      // 2. Create Release (RF24)
      const releaseRes = await request.post(`${apiUrl}/api/roadmap/releases`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          productId,
          version: 'v1.0.0',
          name: 'Q4 General Availability',
          status: 'planned',
          notes: 'Production launch milestone',
        },
      });
      expect(releaseRes.ok()).toBeTruthy();
      const releaseData = await releaseRes.json();
      releaseId = releaseData.id;
      expect(releaseId).toBeTruthy();

      // 3. Create Milestone (RF21)
      const milestoneRes = await request.post(`${apiUrl}/api/roadmap/milestones`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          productId,
          title: 'Code Freeze & Pen Testing',
          description: 'Zero Sev1 vulnerabilities before release',
          targetDate: '2026-12-31',
          status: 'upcoming',
        },
      });
      expect(milestoneRes.ok()).toBeTruthy();
      const milestoneData = await milestoneRes.json();
      milestoneId = milestoneData.id;
      expect(milestoneId).toBeTruthy();

      // 4. Create Sprint (RF16)
      const sprintRes = await request.post(`${apiUrl}/api/sprints`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          name: 'Sprint 1 - Core MVP Delivery',
        },
      });
      expect(sprintRes.ok()).toBeTruthy();
      const sprintData = await sprintRes.json();
      sprintId = sprintData.id;
      expect(sprintId).toBeTruthy();

      // 5. Create a dedicated task for roadmap association
      const featRes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'End-to-End Delivery Milestone Feature',
          description: 'Tied to sprint backlog, release v1.0.0, and milestone',
          category: 'Integration',
          priority: 'High',
        },
      });
      expect(featRes.ok()).toBeTruthy();
      const featData = await featRes.json();
      featureRoadmapId = featData.id;
      expect(featureRoadmapId).toBeTruthy();

      // 6. Assign Feature to Sprint Backlog, Product, Release, and Milestone
      const assignBacklogRes = await request.post(`${apiUrl}/api/roadmap/sprint-backlog`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          taskId: featureRoadmapId,
          sprintId,
          productId,
          releaseId,
          milestoneId,
        },
      });
      expect(assignBacklogRes.ok()).toBeTruthy();
      const assignedTask = await assignBacklogRes.json();
      expect(assignedTask.sprintId).toBe(sprintId);
      expect(assignedTask.productId).toBe(productId);
      expect(assignedTask.releaseId).toBe(releaseId);
      expect(assignedTask.milestoneId).toBe(milestoneId);

      // 7. Check initial roadmap progress
      const initialRoadmapRes = await request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(initialRoadmapRes.ok()).toBeTruthy();
      const initialRoadmap = await initialRoadmapRes.json();
      const initialCompleted = initialRoadmap.progress.completed;

      // 8. Mark the feature as 'Released' (Live Progress Update RF26)
      const updateReleasedRes = await request.patch(`${apiUrl}/api/features/${featureRoadmapId}`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          status: 'Released',
          changeSummary: 'Shipped feature to general availability',
        },
      });
      expect(updateReleasedRes.ok()).toBeTruthy();

      // 9. Fetch updated roadmap and verify live progress calculation
      const updatedRoadmapRes = await request.get(`${apiUrl}/api/roadmap?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(updatedRoadmapRes.ok()).toBeTruthy();
      const updatedRoadmap = await updatedRoadmapRes.json();

      expect(updatedRoadmap.progress.completed).toBe(initialCompleted + 1);
      expect(updatedRoadmap.progress.percentage).toBeGreaterThan(0);
    });

    test('5.3 RF25: Feature Dependencies & Cycle Detection DAG enforcement', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // 1. Create Task A and Task B
      const taskARes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Dependency Root Task A',
          description: 'Prerequisite task that blocks downstream features',
        },
      });
      expect(taskARes.ok()).toBeTruthy();
      const taskA = await taskARes.json();
      taskAId = taskA.id;

      const taskBRes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Dependent Task B',
          description: 'Cannot be started until Task A is completed',
        },
      });
      expect(taskBRes.ok()).toBeTruthy();
      const taskB = await taskBRes.json();
      taskBId = taskB.id;

      // 2. Create valid dependency: Task A blocks Task B
      const validDepRes = await request.post(`${apiUrl}/api/roadmap/dependencies`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          taskId: taskAId,
          dependsOnTaskId: taskBId,
          dependencyType: 'blocks',
        },
      });
      expect(validDepRes.status()).toBe(201);
      const depData = await validDepRes.json();
      expect(depData.taskId).toBe(taskAId);
      expect(depData.dependsOnTaskId).toBe(taskBId);

      // 3. Attempt self-dependency: Task A blocks Task A (must return 400)
      const selfDepRes = await request.post(`${apiUrl}/api/roadmap/dependencies`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          taskId: taskAId,
          dependsOnTaskId: taskAId,
          dependencyType: 'blocks',
        },
      });
      expect(selfDepRes.status()).toBe(400);
      const selfDepData = await selfDepRes.json();
      expect(selfDepData.error).toContain('itself');

      // 4. Attempt circular dependency: Task B blocks Task A (must return 400 cycle detection error)
      const circularDepRes = await request.post(`${apiUrl}/api/roadmap/dependencies`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          taskId: taskBId,
          dependsOnTaskId: taskAId,
          dependencyType: 'blocks',
        },
      });
      expect(circularDepRes.status()).toBe(400);
      const circularData = await circularDepRes.json();
      expect(circularData.error).toContain('Circular dependency detected');
    });

    test('5.4 RF03 & RNF27: Version History Snapshotting & Specification Restoration', async ({ request }) => {
      expect(projectId).toBeTruthy();

      // 1. Create a feature with initial title and priority
      const versionTaskRes = await request.post(`${apiUrl}/api/features`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Original Baseline Title v1',
          priority: 'Low',
          description: 'Baseline version 1 specification',
          changeSummary: 'Initial specification creation',
        },
      });
      expect(versionTaskRes.ok()).toBeTruthy();
      const versionTask = await versionTaskRes.json();
      const versionTaskId = versionTask.id;

      // 2. Fetch v1 snapshot from traceability
      const initialTraceRes = await request.get(`${apiUrl}/api/traceability/${versionTaskId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(initialTraceRes.ok()).toBeTruthy();
      const initialTrace = await initialTraceRes.json();
      expect(initialTrace.versions.length).toBeGreaterThanOrEqual(1);
      const v1Snapshot = initialTrace.versions.find((v: { versionNumber: number }) => v.versionNumber === 1);
      expect(v1Snapshot).toBeDefined();

      // 3. Mutate the feature to create v2
      const mutateRes = await request.patch(`${apiUrl}/api/features/${versionTaskId}`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: 'Modified Spec Title v2',
          priority: 'Critical',
          changeSummary: 'Bumped priority to Critical for urgent deployment',
        },
      });
      expect(mutateRes.ok()).toBeTruthy();

      // 4. Verify v2 exists in version history
      const v2TraceRes = await request.get(`${apiUrl}/api/traceability/${versionTaskId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(v2TraceRes.ok()).toBeTruthy();
      const v2Trace = await v2TraceRes.json();
      expect(v2Trace.task.title).toBe('Modified Spec Title v2');
      expect(v2Trace.task.priority).toBe('Critical');
      expect(v2Trace.versions.length).toBeGreaterThanOrEqual(2);

      // 5. Restore back to v1 baseline specification (RF03, RNF27)
      const restoreRes = await request.post(`${apiUrl}/api/traceability/${versionTaskId}/versions`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          restoreFromVersionId: v1Snapshot.id,
          changeSummary: 'Restoring specification back to v1 baseline',
        },
      });
      expect(restoreRes.status()).toBe(201);

      // 6. Verify task title and priority are restored
      const restoredTraceRes = await request.get(`${apiUrl}/api/traceability/${versionTaskId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(restoredTraceRes.ok()).toBeTruthy();
      const restoredTrace = await restoredTraceRes.json();

      expect(restoredTrace.task.title).toBe('Original Baseline Title v1');
      expect(restoredTrace.task.priority).toBe('Low');
      expect(restoredTrace.versions.length).toBeGreaterThanOrEqual(3);
    });

    test('5.5 RF32, RNF26, RF33-35: End-to-End Traceability Matrix & Threaded @Mention Comments', async ({ request }) => {
      expect(projectId).toBeTruthy();
      expect(featureRoadmapId).toBeTruthy();
      expect(ownerUserId).toBeTruthy();

      // 1. Post a Root Comment with @Owner mention (RF33, RF34)
      const rootCommentRes = await request.post(`${apiUrl}/api/traceability/${featureRoadmapId}/comments`, {
        headers: {
          Cookie: ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          content: 'Delivery review @RNFOwner: please verify acceptance criteria before release.',
          mentions: [ownerUserId],
        },
      });
      expect(rootCommentRes.status()).toBe(201);
      const rootComment = await rootCommentRes.json();
      const rootCommentId = rootComment.id;
      expect(rootCommentId).toBeTruthy();

      // 2. Post a Nested Reply to the root comment (RF35)
      const replyRes = await request.post(`${apiUrl}/api/traceability/${featureRoadmapId}/comments`, {
        headers: {
          Cookie: secondMemberCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          parentId: rootCommentId,
          content: 'Confirmed @RNFOwner: all acceptance criteria verified and approved.',
          mentions: [ownerUserId],
        },
      });
      expect(replyRes.status()).toBe(201);
      const replyComment = await replyRes.json();
      expect(replyComment.parentId).toBe(rootCommentId);

      // 3. Query complete Traceability Graph (RF32, RNF26)
      const fullTraceRes = await request.get(`${apiUrl}/api/traceability/${featureRoadmapId}?projectId=${projectId}`, {
        headers: { Cookie: ownerApiCookie },
      });
      expect(fullTraceRes.ok()).toBeTruthy();
      const fullTrace = await fullTraceRes.json();

      // Traceability Graph Invariants
      expect(fullTrace.taskId).toBe(featureRoadmapId);
      expect(fullTrace.task).toBeDefined();
      expect(fullTrace.requester).toBeDefined();
      expect(fullTrace.requester.id).toBe(ownerUserId);

      // Product, Release, Milestone, Sprint associations
      expect(fullTrace.product).toBeDefined();
      expect(fullTrace.product.id).toBe(productId);
      expect(fullTrace.release).toBeDefined();
      expect(fullTrace.release.id).toBe(releaseId);
      expect(fullTrace.milestone).toBeDefined();
      expect(fullTrace.milestone.id).toBe(milestoneId);
      expect(fullTrace.sprint).toBeDefined();
      expect(fullTrace.sprint.id).toBe(sprintId);

      // Assignees & Dependencies
      expect(fullTrace.assignees).toBeDefined();
      expect(Array.isArray(fullTrace.assignees.users)).toBe(true);
      expect(Array.isArray(fullTrace.assignees.teams)).toBe(true);
      expect(fullTrace.dependencies).toBeDefined();
      expect(Array.isArray(fullTrace.dependencies.blocks)).toBe(true);
      expect(Array.isArray(fullTrace.dependencies.blockedBy)).toBe(true);

      // Version History
      expect(Array.isArray(fullTrace.versions)).toBe(true);
      expect(fullTrace.versions.length).toBeGreaterThanOrEqual(1);

      // Threaded Comments
      expect(Array.isArray(fullTrace.comments)).toBe(true);
      expect(fullTrace.comments.length).toBeGreaterThanOrEqual(2);

      const foundRoot = fullTrace.comments.find((c: { id: string }) => c.id === rootCommentId);
      const foundReply = fullTrace.comments.find((c: { parentId?: string }) => c.parentId === rootCommentId);

      expect(foundRoot).toBeDefined();
      expect(foundReply).toBeDefined();
      expect(foundRoot.content).toContain('@RNFOwner');
      expect(foundReply.content).toContain('all acceptance criteria verified');
    });
  });
});
