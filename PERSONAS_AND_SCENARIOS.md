# Personas and Scenarios

## 1. Personas

### 1.1 The Customer (The Requester): Lucas
* **Role:** End-user of a B2B SaaS product.
* **Goals:** Wants his pain points solved quickly and wants to know his feedback is actually being heard rather than thrown into a void.
* **Frustrations:** Hates submitting feature requests only to never receive an update on whether it was approved, rejected, or scheduled.

### 1.2 The Product Manager (The Strategist): Sofia
* **Role:** Owns the product vision and backlog.
* **Goals:** Needs to identify high-value features that align with business goals without spending hours manually categorizing duplicate requests.
* **Frustrations:** Overwhelmed by noisy feedback channels, duplicate requests, and subjective arguments over what to build next.

### 1.3 The Software Developer (The Builder): Tiago
* **Role:** Full-stack engineer developing primarily in React and Java.
* **Goals:** Wants clear, unambiguous requirements and acceptance criteria so he can focus on software construction.
* **Frustrations:** Vague feature requests like "make the dashboard better." Hates having to track down PMs to figure out what a user actually meant.

### 1.4 The Project Manager (The Facilitator): Inês
* **Role:** Scrum Master and team workload coordinator.
* **Goals:** Needs to ensure the team isn't overburdened and wants automated metrics on lead time and cycle time to report to management[cite: 7].
* **Frustrations:** Disconnected tools that make it impossible to trace a feature from its initial request to its final deployment[cite: 5].

---

## 2. Scenarios

### Scenario A: The Automated Funnel (From Customer to Backlog)
Lucas submits a feature request asking for a "dark mode" on the platform. The system automatically categorizes the request under "UI/UX" and checks for duplicates[cite: 6]. It finds a similar existing request and prompts Lucas to add his vote to it instead[cite: 6]. As the feature crosses a specific voting threshold, the AI prioritizes it based on low effort and high impact[cite: 6]. Sofia, the PM, reviews the AI's suggestion, clicks "Approve," and the system automatically drafts a User Story formatted for the development team[cite: 6], pushing it directly to the Product Backlog[cite: 6].

### Scenario B: Data-Driven Roadmap Planning
It is time for Sprint Planning. Inês needs to allocate tasks, but the backlog is massive. She opens the PM Dashboard and filters the backlog by the highest weighted votes and lowest AI-estimated implementation effort[cite: 6]. Sofia selects the top three features. The system automatically maps these to the visual Product Roadmap[cite: 6], assigns them to the next release milestone[cite: 6], and triggers an automated email notification[cite: 6] to every customer (including Lucas) who voted for those features, letting them know development is starting.

### Scenario C: The AI-Assisted Sprint
Tiago logs into his developer workspace to start his sprint. Instead of finding a vague, one-line request to "fix the dashboard," he opens a task where the AI has automatically generated User Stories from feature requests[cite: 6]. Because the system provides traceability between features, user stories and implementation[cite: 6], Tiago clicks a link to see the original context and comments from the customer. He writes the React code, pushes his commits, and moves the task to "Done." The system instantly updates the feature status across all team workspaces[cite: 7].

### Scenario D: Metrics and the Feedback Loop
At the end of the sprint, Inês opens the Dashboards and Analytics to prepare for the team's Sprint Retrospective[cite: 7]. She does not have to compile data manually; the system has automatically generated software engineering metrics, including lead time, cycle time, and team workload[cite: 7] based on the completed sprint. When Inês officially marks the sprint release as complete, the system automatically updates the public roadmap progress[cite: 7]. Simultaneously, it triggers a notification to Lucas[cite: 6], letting him know the specific feature he voted heavily on is now live, finally giving him the transparency he has been asking for.