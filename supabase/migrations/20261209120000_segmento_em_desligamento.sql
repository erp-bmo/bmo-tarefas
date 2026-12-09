-- Novo segmento espelhando o status "Em desligamento" do Sistema Interno (Squad Gerencial).
alter table public.bmo_clientes drop constraint if exists bmo_clientes_segmento_check;
alter table public.bmo_clientes add constraint bmo_clientes_segmento_check
  check (segmento = any (array['Em Implementação','Implementado','Em Desligamento','Churn']));
