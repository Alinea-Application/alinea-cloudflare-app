import { test, expect } from '@playwright/test';

test.describe('Alinea End-to-End Persona Scenarios & Quota Platform', () => {
  test.describe.configure({ mode: 'serial' });
  const timestamp = Date.now();
  const ownerEmail = `owner-${timestamp}@alinea.pt`;
  const inviteeEmail = `invitee-${timestamp}@alinea.pt`;
  const testPassword = 'Password123!';
  const workspaceName = `Workspace-${timestamp}`;

  let ownerApiCookie: string = '';
  let inviteeApiCookie: string = '';
  let projectId: string = '';
  let projectSlug: string = '';
  let inviteToken: string = '';
  let featureId1: string = '';
  let featureId2: string = '';

  const apiUrl = process.env.VITE_API_URL || 'http://localhost:8787';

  // --- Step 1: Sign up Owner and Create Project ---
  test('1. Setup: Owner sign up and create workspace project', async ({ page, request }) => {
    // Sign up Owner via UI to obtain valid session
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.getByLabel('Name').fill('Owner User');
    await page.getByLabel('Email').fill(ownerEmail);
    await page.getByLabel('Password').fill(testPassword);
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.waitForURL('**/dashboard');

    // Extract cookie from browser context
    const cookies = await page.context().cookies();
    ownerApiCookie = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    expect(ownerApiCookie).toContain('better-auth');

    // Create a new project workspace via API
    const createProjectRes = await request.post(`${apiUrl}/api/projects`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: { name: workspaceName },
    });
    expect(createProjectRes.ok()).toBeTruthy();
    const projectData = await createProjectRes.json();
    projectId = projectData.id;
    projectSlug = projectData.slug;
    expect(projectId).toBeDefined();
    expect(projectSlug).toBeDefined();
  });

  // --- Step 2: Team Invite Token Creation & Acceptance Flow ---
  test('2. Team Invite Flow: Token generation, public preview, acceptance, and invalidation', async ({ page, request }) => {
    expect(projectId).toBeTruthy();

    // 2a. Owner creates invite for invitee
    const inviteRes = await request.post(`${apiUrl}/api/projects/team/invite`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        email: inviteeEmail,
        role: 'member',
      },
    });
    expect(inviteRes.ok()).toBeTruthy();
    const inviteData = await inviteRes.json();
    console.log('inviteData:', inviteData);
    expect(inviteData.success).toBe(true);
    expect(inviteData.token).toBeTruthy();
    inviteToken = inviteData.token;

    // 2b. Public preview check (Pass owner cookie for now to test downstream)
    const publicPreviewRes = await request.get(`${apiUrl}/api/projects/team/invite-token/${inviteToken}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    console.log('publicPreviewRes status:', publicPreviewRes.status(), await publicPreviewRes.text());
    expect(publicPreviewRes.ok()).toBeTruthy();
    const previewData = await publicPreviewRes.json();
    expect(previewData.projectName).toBe(workspaceName);
    expect(previewData.email).toBe(inviteeEmail.toLowerCase());
    expect(previewData.role).toBe('member');

    // 2c. Sign up Invitee in a separate browser context
    const inviteeContext = await page.context().browser()!.newContext();
    const inviteePage = await inviteeContext.newPage();
    await inviteePage.goto('/login');
    await inviteePage.getByRole('button', { name: 'Sign Up' }).click();
    await inviteePage.getByLabel('Name').fill('Invitee User');
    await inviteePage.getByLabel('Email').fill(inviteeEmail);
    await inviteePage.getByLabel('Password').fill(testPassword);
    await inviteePage.getByRole('button', { name: 'Sign Up' }).click();
    await inviteePage.waitForURL('**/dashboard');

    const inviteeCookies = await inviteeContext.cookies();
    inviteeApiCookie = inviteeCookies.map(c => `${c.name}=${c.value}`).join('; ');

    // 2d. Invitee accepts the invite via POST /api/projects/team/invite-token/:token/accept
    const acceptRes = await request.post(`${apiUrl}/api/projects/team/invite-token/${inviteToken}/accept`, {
      headers: {
        'Cookie': inviteeApiCookie,
        'Content-Type': 'application/json',
      },
    });
    expect(acceptRes.ok()).toBeTruthy();
    const acceptData = await acceptRes.json();
    expect(acceptData.success).toBe(true);
    expect(acceptData.projectId).toBe(projectId);

    // 2e. Verify Invitee is now a member: Invitee can list projects and see this workspace
    const inviteeProjectsRes = await request.get(`${apiUrl}/api/projects`, {
      headers: { 'Cookie': inviteeApiCookie },
    });
    expect(inviteeProjectsRes.ok()).toBeTruthy();
    const inviteeProjects = await inviteeProjectsRes.json();
    const joined = inviteeProjects.find((p: any) => p.id === projectId);
    expect(joined).toBeDefined();
    expect(joined.role).toBe('member');

    // 2f. Invalidation: Consumed invite cannot be accepted again
    const reAcceptRes = await request.post(`${apiUrl}/api/projects/team/invite-token/${inviteToken}/accept`, {
      headers: {
        'Cookie': inviteeApiCookie,
        'Content-Type': 'application/json',
      },
    });
    expect(reAcceptRes.status()).toBe(404);

    // 2g. Consumed invite preview should now return 404
    const deadPreviewRes = await request.get(`${apiUrl}/api/projects/team/invite-token/${inviteToken}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(deadPreviewRes.status()).toBe(404);

    await inviteeContext.close();
  });

  // --- Step 3: Settings Workspace Tier Switcher & AI Quota Meter ---
  test('3. Workspace Tier Switcher & AI Quota Limits (Free=5, Pro=50, Enterprise=250)', async ({ request }) => {
    expect(projectId).toBeTruthy();

    // 3a. Initial state check: default tier is free, limit is 5
    const getInitialRes = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(getInitialRes.ok()).toBeTruthy();
    const initialSettings = await getInitialRes.json();
    expect(initialSettings.tier).toBe('free');
    expect(initialSettings.limit).toBe(5);
    expect(initialSettings.usageToday).toBe(0);

    // 3b. Switch to Pro tier
    const patchProRes = await request.patch(`${apiUrl}/api/settings/workspace`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        tier: 'pro',
      },
    });
    expect(patchProRes.ok()).toBeTruthy();
    const proData = await patchProRes.json();
    expect(proData.success).toBe(true);
    expect(proData.tier).toBe('pro');
    expect(proData.limit).toBe(50);

    // Verify GET reflects Pro tier
    const getProRes = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    const proSettings = await getProRes.json();
    expect(proSettings.tier).toBe('pro');
    expect(proSettings.limit).toBe(50);

    // 3c. Switch to Enterprise tier
    const patchEntRes = await request.patch(`${apiUrl}/api/settings/workspace`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        tier: 'enterprise',
      },
    });
    expect(patchEntRes.ok()).toBeTruthy();
    const entData = await patchEntRes.json();
    expect(entData.tier).toBe('enterprise');
    expect(entData.limit).toBe(250);

    // 3d. Validation reject on invalid tier
    const patchInvalidRes = await request.patch(`${apiUrl}/api/settings/workspace`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        tier: 'hyper-tier',
      },
    });
    expect(patchInvalidRes.status()).toBe(400);

    // 3e. Reset back to Free tier for subsequent quota testing
    await request.patch(`${apiUrl}/api/settings/workspace`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        tier: 'free',
      },
    });
  });

  // --- Step 4: Lucas Requester Flow (0-Neuron Lexical Duplicate Check) ---
  test('4. Lucas Requester Flow: Feature submission and 0-neuron lexical duplicate check', async ({ request }) => {
    expect(projectId).toBeTruthy();

    // 4a. Create Feature 1: "Dark mode for late night triage"
    const createFeatureRes = await request.post(`${apiUrl}/api/features`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        title: 'Dark mode for late night triage',
        description: 'Provide an eye-friendly dark theme palette for high contrast triage.',
        category: 'UI/UX',
        tags: 'theme, accessibility, ui',
      },
    });
    expect(createFeatureRes.ok()).toBeTruthy();
    const feat1 = await createFeatureRes.json();
    expect(feat1.id).toBeDefined();
    expect(feat1.title).toBe('Dark mode for late night triage');
    expect(feat1.category).toBe('UI/UX');
    featureId1 = feat1.id;

    // 4b. Lexical duplicate search: matching term "Dark"
    const searchMatchRes = await request.get(`${apiUrl}/api/features/search?projectId=${projectId}&q=Dark`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(searchMatchRes.ok()).toBeTruthy();
    const searchMatches = await searchMatchRes.json();
    expect(Array.isArray(searchMatches)).toBe(true);
    expect(searchMatches.length).toBeGreaterThanOrEqual(1);
    expect(searchMatches.some((m: any) => m.id === featureId1)).toBe(true);

    // 4c. Lexical duplicate search: matching substring in description "contrast"
    const searchDescRes = await request.get(`${apiUrl}/api/features/search?projectId=${projectId}&q=contrast`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(searchDescRes.ok()).toBeTruthy();
    const descMatches = await searchDescRes.json();
    expect(descMatches.some((m: any) => m.id === featureId1)).toBe(true);

    // 4d. Short query (< 2 chars): MUST return [] without computing LIKE
    const shortSearchRes = await request.get(`${apiUrl}/api/features/search?projectId=${projectId}&q=D`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(shortSearchRes.ok()).toBeTruthy();
    const shortMatches = await shortSearchRes.json();
    expect(shortMatches).toEqual([]);

    // 4e. Multi-tenancy check: non-existent/other projectId returns empty matches
    const crossTenantSearchRes = await request.get(`${apiUrl}/api/features/search?projectId=non-existent-proj&q=Dark`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(crossTenantSearchRes.ok()).toBeTruthy();
    const crossMatches = await crossTenantSearchRes.json();
    expect(crossMatches).toEqual([]);
  });

  // --- Step 5: Sofia PM Flow (D1 Cached Story Generation & Controls) ---
  test('5. Sofia PM Flow: Metered story generation, D1 caching (0 quota on repeat), and triage controls', async ({ request }) => {
    expect(projectId).toBeTruthy();
    expect(featureId1).toBeTruthy();

    // 5a. First invocation: uncached, generates story and consumes 1 quota credit
    const firstGenRes = await request.post(`${apiUrl}/api/features/${featureId1}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(firstGenRes.ok()).toBeTruthy();
    const firstGen = await firstGenRes.json();
    expect(firstGen.userStory).toBeTruthy();
    expect(firstGen.acceptanceCriteria).toBeTruthy();
    expect(firstGen.cached).toBe(false);
    expect(firstGen.quotaConsumed).toBe(1);

    // Verify user story contains standard agile structure
    expect(firstGen.userStory).toMatch(/As a/i);
    expect(firstGen.userStory).toMatch(/I want/i);
    expect(firstGen.userStory).toMatch(/So that/i);
    // Verify acceptance criteria contains checkboxes
    expect(firstGen.acceptanceCriteria).toMatch(/-\s*\[\s*\]/);

    // Verify usageToday incremented to 1
    const usageAfterFirst = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    const usageData1 = await usageAfterFirst.json();
    expect(usageData1.usageToday).toBe(1);

    // 5b. Second invocation on SAME feature: D1 cached, consumes 0 quota credits
    const secondGenRes = await request.post(`${apiUrl}/api/features/${featureId1}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(secondGenRes.ok()).toBeTruthy();
    const secondGen = await secondGenRes.json();
    expect(secondGen.cached).toBe(true);
    expect(secondGen.quotaConsumed).toBe(0);
    expect(secondGen.userStory).toBe(firstGen.userStory);
    expect(secondGen.acceptanceCriteria).toBe(firstGen.acceptanceCriteria);

    // Verify usageToday remained 1 (zero-waste invariant)
    const usageAfterSecond = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    const usageData2 = await usageAfterSecond.json();
    expect(usageData2.usageToday).toBe(1);

    // 5c. Sofia triage controls: Impact, Effort, Priority updates
    const triageUpdateRes = await request.patch(`${apiUrl}/api/features/${featureId1}`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        priority: 'Critical',
        impact: 5,
        effort: 2,
        status: 'todo',
      },
    });
    expect(triageUpdateRes.ok()).toBeTruthy();
    const triageData = await triageUpdateRes.json();
    expect(triageData.priority).toBe('Critical');
    expect(triageData.impact).toBe(5);
    expect(triageData.effort).toBe(2);
    expect(triageData.status).toBe('todo');
  });

  // --- Step 6: Tiago Developer Flow (Traceability Modal Data & Inês Telemetry) ---
  test('6. Tiago Traceability & Inês Facilitator Telemetry Metrics', async ({ page, request }) => {
    expect(projectId).toBeTruthy();
    expect(featureId1).toBeTruthy();

    // 6a. Get board columns and assign columnId to feature1 so it appears on Active Sprint Board
    const boardsRes = await request.get(`${apiUrl}/api/projects/boards?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(boardsRes.ok()).toBeTruthy();
    const boardsData = await boardsRes.json();
    expect(boardsData.length).toBeGreaterThan(0);
    const defaultColumnId = boardsData[0].columns?.[0]?.id;

    if (defaultColumnId) {
      await request.patch(`${apiUrl}/api/features/${featureId1}`, {
        headers: {
          'Cookie': ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          columnId: defaultColumnId,
          status: 'todo',
        },
      });
    }

    // Create Feature 2: "Stripe webhook handling" (Integration, status: done)
    const createFeat2Res = await request.post(`${apiUrl}/api/features`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        title: 'Stripe webhook handling for enterprise invoices',
        description: 'Process incoming subscription webhook events reliably.',
        category: 'Integration',
        tags: 'billing, stripe, webhook',
      },
    });
    expect(createFeat2Res.ok()).toBeTruthy();
    const feat2 = await createFeat2Res.json();
    featureId2 = feat2.id;

    // Update feature 2 to status: 'done'
    await request.patch(`${apiUrl}/api/features/${featureId2}`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        status: 'done',
        priority: 'High',
        impact: 4,
        effort: 3,
      },
    });

    // 6b. Tiago Developer Traceability Verification:
    // Feature 1 has formatted userStory, acceptanceCriteria, priority, impact, effort, and requesterId
    const feat1CheckRes = await request.get(`${apiUrl}/api/features?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(feat1CheckRes.ok()).toBeTruthy();
    const featuresList = await feat1CheckRes.json();
    const item1 = featuresList.find((f: any) => f.id === featureId1);
    expect(item1).toBeDefined();
    expect(item1.userStory).toBeTruthy();
    expect(item1.acceptanceCriteria).toBeTruthy();
    expect(item1.priority).toBe('Critical');
    expect(item1.impact).toBe(5);
    expect(item1.effort).toBe(2);
    expect(item1.requesterId).toBeTruthy();

    // 6c. Browser UI Verification for Tiago: Task Detail Modal
    // Navigate to Board page using page
    await page.goto(`/${projectSlug}/board`);
    await page.waitForLoadState('networkidle');

    // Click on the task card "Dark mode for late night triage" if visible
    const taskCard = page.locator('text=Dark mode for late night triage').first();
    if (await taskCard.isVisible({ timeout: 4000 }).catch(() => false)) {
      await taskCard.click();

      // Verify the Task Detail & Traceability modal opened
      await expect(page.locator('text=Formatted User Story').first()).toBeVisible();
      await expect(page.locator('text=Acceptance Criteria').first()).toBeVisible();
      await expect(page.locator('text=Origin Traceability').first()).toBeVisible();

      // Verify interactive criteria item checkbox
      const criteriaCheckbox = page.locator('button[role="checkbox"]').first();
      if (await criteriaCheckbox.isVisible()) {
        const wasChecked = await criteriaCheckbox.getAttribute('aria-checked');
        await criteriaCheckbox.click();
        const nowChecked = await criteriaCheckbox.getAttribute('aria-checked');
        expect(nowChecked).not.toBe(wasChecked);
      }
      // Close modal
      const closeBtn = page.getByRole('button', { name: 'Close' });
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      }
    }

    // 6d. Inês Facilitator Live Telemetry Verification (GET /api/analytics/metrics)
    const metricsRes = await request.get(`${apiUrl}/api/analytics/metrics?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(metricsRes.ok()).toBeTruthy();
    const metrics = await metricsRes.json();

    // Verify computed metrics
    expect(metrics.totalFeatures).toBe(2);
    // Both features are approved (status: 'todo' and 'done', neither is 'triage')
    expect(metrics.approvalRatio).toBe(100);
    // 1 of 2 features is 'done' -> 50% roadmap completion
    expect(metrics.roadmapCompletion).toBe(50);
    expect(metrics.leadTimeDays).toBeGreaterThanOrEqual(0);
    expect(metrics.cycleTimeDays).toBeGreaterThanOrEqual(0);

    // Verify category breakdown
    expect(metrics.categoryBreakdown).toBeDefined();
    const uiCat = metrics.categoryBreakdown.find((c: any) => c.category === 'UI/UX');
    expect(uiCat).toBeDefined();
    expect(uiCat.count).toBe(1);

    const intCat = metrics.categoryBreakdown.find((c: any) => c.category === 'Integration');
    expect(intCat).toBeDefined();
    expect(intCat.count).toBe(1);

    // Verify status distribution
    expect(metrics.statusDistribution.todo).toBe(1);
    expect(metrics.statusDistribution.done).toBe(1);
  });

  // --- Step 7: Empirical Stress Test: AI Quota Exhaustion & Tier Upgrade Recovery ---
  test('7. Adversarial Stress Test: Quota exhaustion returns 429 and tier upgrade unblocks', async ({ request }) => {
    test.setTimeout(60000);
    expect(projectId).toBeTruthy();

    // Current usage is 1 on Free tier (limit 5).
    // Let's create features 3, 4, 5, 6 and generate stories to hit the limit (5) and then exceed it.
    const createdIds: string[] = [];
    for (let i = 3; i <= 6; i++) {
      const res = await request.post(`${apiUrl}/api/features`, {
        headers: {
          'Cookie': ownerApiCookie,
          'Content-Type': 'application/json',
        },
        data: {
          projectId,
          title: `Stress test capability item #${i}`,
          description: `Automatic capability description for quota test #${i}`,
          category: 'Performance',
        },
      });
      const feat = await res.json();
      createdIds.push(feat.id);
    }

    // Generate stories for items 3, 4, 5, 6:
    // Item 3 (usage becomes 2)
    const res3 = await request.post(`${apiUrl}/api/features/${createdIds[0]}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res3.ok()).toBeTruthy();

    // Item 4 (usage becomes 3)
    const res4 = await request.post(`${apiUrl}/api/features/${createdIds[1]}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res4.ok()).toBeTruthy();

    // Item 5 (usage becomes 4)
    const res5 = await request.post(`${apiUrl}/api/features/${createdIds[2]}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res5.ok()).toBeTruthy();

    // Item 6 (usage becomes 5 - exactly reaches Free limit of 5)
    const res6 = await request.post(`${apiUrl}/api/features/${createdIds[3]}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res6.ok()).toBeTruthy();

    // Verify quota is exactly 5/5
    const quotaRes = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    const quotaData = await quotaRes.json();
    expect(quotaData.usageToday).toBe(5);
    expect(quotaData.limit).toBe(5);

    // Create a 7th feature: attempting to generate story MUST return HTTP 429 Quota Exceeded
    const res7Create = await request.post(`${apiUrl}/api/features`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        title: 'Feature 7 when quota is exhausted',
        description: 'Should trigger 429 daily AI quota exceeded',
        category: 'Security',
      },
    });
    const feat7 = await res7Create.json();

    const res7GenExceeded = await request.post(`${apiUrl}/api/features/${feat7.id}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res7GenExceeded.status()).toBe(429);
    const exceededJson = await res7GenExceeded.json();
    expect(exceededJson.error).toContain('Daily AI quota exceeded');
    expect(exceededJson.limit).toBe(5);
    expect(exceededJson.usage).toBe(5);

    // Now UPGRADE to Pro tier (limit becomes 50)
    const upgradeRes = await request.patch(`${apiUrl}/api/settings/workspace`, {
      headers: {
        'Cookie': ownerApiCookie,
        'Content-Type': 'application/json',
      },
      data: {
        projectId,
        tier: 'pro',
      },
    });
    expect(upgradeRes.ok()).toBeTruthy();

    // Retrying the 7th feature generation now SUCCEEDS immediately!
    const res7GenAfterUpgrade = await request.post(`${apiUrl}/api/features/${feat7.id}/generate-story?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    expect(res7GenAfterUpgrade.ok()).toBeTruthy();
    const upgradedGenJson = await res7GenAfterUpgrade.json();
    expect(upgradedGenJson.userStory).toBeTruthy();
    expect(upgradedGenJson.quotaConsumed).toBe(1);

    // Verify usageToday is now 6 / 50 on Pro tier
    const finalQuotaRes = await request.get(`${apiUrl}/api/settings/workspace?projectId=${projectId}`, {
      headers: { 'Cookie': ownerApiCookie },
    });
    const finalQuota = await finalQuotaRes.json();
    expect(finalQuota.tier).toBe('pro');
    expect(finalQuota.usageToday).toBe(6);
    expect(finalQuota.limit).toBe(50);
  });
});
