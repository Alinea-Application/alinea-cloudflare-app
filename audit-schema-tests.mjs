import { test } from 'node:test';
import assert from 'node:assert/strict';
import {safeParse} from 'valibot';
import {createFeatureSchema, updateTriageSchema, searchFeaturesSchema, suggestPrioritySchema, generateStorySchema} from './server/src/schemas/features.ts';
import {createReleaseSchema, createMilestoneSchema, createDependencySchema, assignSprintBacklogSchema} from './server/src/schemas/roadmap.ts';
import {createCommentSchema, createVersionSnapshotSchema} from './server/src/schemas/traceability.ts';
import {createWorkTeamSchema, updateTaskAssigneesSchema} from './server/src/schemas/team.ts';
const f={title:'Pedido de auditoria',projectId:'audit-project',description:'Demonstração de validação'};
const cases=[
 ['US-01 aceita pedido válido',createFeatureSchema,f,true],
 ['US-01 rejeita título vazio',createFeatureSchema,{...f,title:''},false],
 ['US-01 rejeita projeto vazio',createFeatureSchema,{...f,projectId:''},false],
 ['US-02 aceita categoria UI/UX',createFeatureSchema,{...f,category:'UI/UX'},true],
 ['US-02 rejeita categoria inválida',createFeatureSchema,{...f,category:'invalid'},false],
 ['US-03 aceita lista de tags',createFeatureSchema,{...f,tags:['test','ui']},true],
 ['US-03 rejeita tag numérica',createFeatureSchema,{...f,tags:[42]},false],
 ['US-04 aceita pesquisa',searchFeaturesSchema,{projectId:'audit-project',q:'pedido'},true],
 ['US-04 rejeita projeto ausente',searchFeaturesSchema,{q:'pedido'},false],
 ['US-08 aceita prioridade Critical',updateTriageSchema,{priority:'Critical'},true],
 ['US-08 rejeita prioridade inválida',updateTriageSchema,{priority:'Urgent'},false],
 ['US-09 aceita limites 1 e 5',updateTriageSchema,{impact:1,effort:5},true],
 ['US-09 rejeita impacto 0',updateTriageSchema,{impact:0},false],
 ['US-09 rejeita esforço 6',updateTriageSchema,{effort:6},false],
 ['US-10 valida opção de simulação offline',suggestPrioritySchema,{simulateOffline:true},true],
 ['US-19 rejeita opção force não booleana',generateStorySchema,{force:'yes'},false],
 ['US-12 permite retirar sprint',assignSprintBacklogSchema,{projectId:'audit-project',taskId:'task-1',sprintId:null},true],
 ['US-16 aceita release válido',createReleaseSchema,{projectId:'audit-project',productId:'prod-1',name:'R1',version:'1.0'},true],
 ['US-16 rejeita estado de release inválido',createReleaseSchema,{projectId:'audit-project',productId:'prod-1',name:'R1',version:'1.0',status:'invalid'},false],
 ['US-17 rejeita marco sem data',createMilestoneSchema,{projectId:'audit-project',title:'M1'},false],
 ['US-18 rejeita dependência sem tarefa de destino',createDependencySchema,{projectId:'audit-project',taskId:'task-1'},false],
 ['US-06 aceita pedido de snapshot',createVersionSnapshotSchema,{projectId:'audit-project',changeSummary:'auditoria'},true],
 ['US-23 rejeita comentário vazio',createCommentSchema,{projectId:'audit-project',content:''},false],
 ['US-24 aceita menções por ID',createCommentSchema,{projectId:'audit-project',content:'@Membro',mentions:['member-1']},true],
 ['US-14 aceita múltiplos membros e equipas',updateTaskAssigneesSchema,{userIds:['u1','u2'],teamIds:['t1','t2']},true],
 ['US-26 rejeita equipa sem nome',createWorkTeamSchema,{name:''},false],
];
for(const [name,schema,data,expected] of cases) test(name,()=>assert.equal(safeParse(schema,data).success,expected));
// Previously failing criteria; regression checks target the schema layer only.
test('US-01 aceitação: descrição obrigatória no esquema de criação',()=>assert.equal(safeParse(createFeatureSchema,{title:'Sem descrição',projectId:'audit-project'}).success,false));
test('US-13 aceitação: rejeição de estado arbitrário no esquema de atualização',()=>assert.equal(safeParse(updateTriageSchema,{status:'not-a-valid-state'}).success,false));

// Regression coverage of whitespace, quick-add compatibility and legacy status consumers.
test('US-01 rejeita descrição só com espaços em novo pedido',()=>assert.equal(safeParse(createFeatureSchema,{...f,description:'   '}).success,false));
test('US-01 rejeita título só com espaços',()=>assert.equal(safeParse(createFeatureSchema,{...f,title:'   '}).success,false));
test('US-01 mantém criação rápida explícita de rascunho Kanban',()=>assert.equal(safeParse(createFeatureSchema,{title:'Draft',projectId:'audit-project',columnId:'col-1',status:'Planned'}).success,true));
test('US-01 status sozinho não dispensa descrição',()=>assert.equal(safeParse(createFeatureSchema,{title:'Draft',projectId:'audit-project',status:'Planned'}).success,false));
test('US-13 rejeita estado arbitrário no esquema de criação',()=>assert.equal(safeParse(createFeatureSchema,{...f,status:'invalid'}).success,false));
test('US-13 aceita todos os estados canónicos',()=>{ for(const status of ['Under Review','Planned','In Progress','In Review','Released']) assert.equal(safeParse(updateTriageSchema,{status}).success,true); });
test('US-13 mantém aliases legados todo e done usados no E2E',()=>{for(const status of ['todo','done','triage','in_progress','in_review']) assert.equal(safeParse(updateTriageSchema,{status}).success,true);});
test('US-13 mantém PATCH sem status válido',()=>assert.equal(safeParse(updateTriageSchema,{priority:'High'}).success,true));
